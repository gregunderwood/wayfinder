import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { createNuwaStacks } from 'nuwa';
import pinnedLookups from '../cdk.context.json';
import cdkSettings from '../cdk.json';
import { CONFIG } from './config';

interface SynthesizedTemplates {
  foundation: Template;
  host: Template;
  uptime: Template;
}

function synthesizeTemplates(): SynthesizedTemplates {
  // The feature flags and pinned AMI a deploy uses, so the resource IDs here are production's.
  const app = new App({
    context: { ...cdkSettings.context, ...pinnedLookups },
  });
  const stacks = createNuwaStacks(app, CONFIG);
  return {
    foundation: Template.fromStack(stacks.foundation),
    host: Template.fromStack(stacks.host),
    uptime: Template.fromStack(stacks.uptime),
  };
}

function logicalIdsOf(template: Template, resourceType: string): string[] {
  return Object.keys(template.findResources(resourceType));
}

const { foundation, host, uptime } = synthesizeTemplates();

describe('what a deploy must never replace by accident', () => {
  it.each([
    ['AWS::Route53::HostedZone', ['ZoneA5DE4B68']],
    ['AWS::EC2::EIP', ['WebIp']],
    ['AWS::EC2::Volume', ['DataVolume175940C2']],
    ['AWS::S3::Bucket', ['BackupBucket26B8E51C']],
    [
      'AWS::ECR::Repository',
      ['WebRepository0EB245C6', 'ApiRepositoryB8378B43'],
    ],
    ['AWS::IAM::OIDCProvider', ['GitHubOidcA2A496A3']],
  ])('keeps the ID of each %s', (resourceType, deployedLogicalIds) => {
    expect(logicalIdsOf(foundation, resourceType)).toEqual(deployedLogicalIds);
  });

  it('keeps the host, whose ID ends in a hash of its user data', () => {
    expect(logicalIdsOf(host, 'AWS::EC2::Instance')).toEqual([
      'Web3C8945DB1a6a90626a3b9442',
    ]);
  });
});

describe('the foundation stack', () => {
  it('lets only the production environment of this repo assume the deploy role', () => {
    foundation.hasResourceProperties('AWS::IAM::Role', {
      RoleName: 'wayfinder-github-deploy',
      AssumeRolePolicyDocument: {
        Statement: [
          Match.objectLike({
            Action: 'sts:AssumeRoleWithWebIdentity',
            Condition: {
              StringEquals: {
                'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com',
                'token.actions.githubusercontent.com:sub':
                  'repo:gregunderwood@313113/wayfinder@1435180502:environment:production',
              },
            },
          }),
        ],
      },
    });
  });

  it('limits SendCommand on instances to the tagged web host', () => {
    foundation.hasResourceProperties('AWS::IAM::Policy', {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Sid: 'RunCommandsOnTheWebHostOnly',
            Action: 'ssm:SendCommand',
            Condition: {
              StringEquals: { 'ssm:resourceTag/wayfinder:role': 'web' },
            },
          }),
        ]),
      },
    });
  });

  it('lets the deploy role check whether an image was already built', () => {
    foundation.hasResourceProperties('AWS::IAM::Policy', {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({ Action: Match.arrayWith(['ecr:DescribeImages']) }),
        ]),
      },
    });
  });

  it('keeps the IP and both image repositories if the stack is ever deleted', () => {
    foundation.hasResource('AWS::EC2::EIP', { DeletionPolicy: 'Retain' });
    const repositories = foundation.findResources('AWS::ECR::Repository', {
      DeletionPolicy: 'Retain',
      Properties: Match.objectLike({ ImageTagMutability: 'IMMUTABLE' }),
    });
    expect(
      Object.values(repositories).map(
        (repository) => repository.Properties.RepositoryName,
      ),
    ).toEqual(['wayfinder/web', 'wayfinder/api']);
  });

  it('keeps an encrypted data volume in the host zone if the stack is ever deleted', () => {
    foundation.hasResource('AWS::EC2::Volume', {
      DeletionPolicy: 'Retain',
      Properties: Match.objectLike({
        AvailabilityZone: CONFIG.availabilityZone,
        Encrypted: true,
      }),
    });
  });

  it('keeps backups private, encrypted, versioned and for 30 days', () => {
    foundation.hasResource('AWS::S3::Bucket', {
      DeletionPolicy: 'Retain',
      Properties: Match.objectLike({
        BucketName: CONFIG.backupBucketName,
        VersioningConfiguration: { Status: 'Enabled' },
        PublicAccessBlockConfiguration: {
          BlockPublicAcls: true,
          BlockPublicPolicy: true,
          IgnorePublicAcls: true,
          RestrictPublicBuckets: true,
        },
        BucketEncryption: Match.objectLike({
          ServerSideEncryptionConfiguration: [
            Match.objectLike({
              ServerSideEncryptionByDefault: { SSEAlgorithm: 'AES256' },
            }),
          ],
        }),
        LifecycleConfiguration: {
          Rules: [
            Match.objectLike({
              ExpirationInDays: 30,
              NoncurrentVersionExpiration: { NoncurrentDays: 30 },
            }),
          ],
        },
      }),
    });
    foundation.hasResourceProperties('AWS::S3::BucketPolicy', {
      PolicyDocument: Match.objectLike({
        Statement: Match.arrayWith([
          Match.objectLike({
            Effect: 'Deny',
            Condition: { Bool: { 'aws:SecureTransport': 'false' } },
          }),
        ]),
      }),
    });
  });

  it('sends budget alerts to the alerts topic', () => {
    foundation.hasResourceProperties('AWS::Budgets::Budget', {
      Budget: Match.objectLike({ BudgetLimit: { Amount: 30, Unit: 'USD' } }),
      NotificationsWithSubscribers: Match.arrayWith([
        Match.objectLike({
          Notification: Match.objectLike({ NotificationType: 'FORECASTED' }),
          Subscribers: [Match.objectLike({ SubscriptionType: 'SNS' })],
        }),
      ]),
    });
  });

  it('restricts certificate issuance to Let’s Encrypt', () => {
    foundation.hasResourceProperties('AWS::Route53::RecordSet', {
      Type: 'CAA',
      ResourceRecords: ['0 issue "letsencrypt.org"', '0 issuewild ";"'],
    });
  });
});

describe('the host stack', () => {
  it('opens only the web ports, and no SSH', () => {
    const securityGroups = host.findResources('AWS::EC2::SecurityGroup');
    const ingressRules = Object.values(securityGroups).flatMap(
      (securityGroup) => securityGroup.Properties.SecurityGroupIngress ?? [],
    );
    const ports = ingressRules.map(
      (rule: { IpProtocol: string; FromPort: number }) =>
        `${rule.IpProtocol}/${rule.FromPort}`,
    );
    expect(ports.sort()).toEqual(['tcp/443', 'tcp/80', 'udp/443']);
  });

  it('runs a tagged, IMDSv2-only Graviton instance on an encrypted disk', () => {
    host.hasResourceProperties('AWS::EC2::Instance', {
      InstanceType: 't4g.small',
      BlockDeviceMappings: [
        Match.objectLike({ Ebs: Match.objectLike({ Encrypted: true }) }),
      ],
      Tags: Match.arrayWith([{ Key: 'wayfinder:role', Value: 'web' }]),
    });
    host.hasResourceProperties('AWS::EC2::LaunchTemplate', {
      LaunchTemplateData: { MetadataOptions: { HttpTokens: 'required' } },
    });
  });

  it('lets the host read only its own secrets, and never delete a backup', () => {
    const policies = JSON.stringify(host.findResources('AWS::IAM::Policy'));
    for (const parameterName of CONFIG.secretParameters) {
      expect(policies).toContain(`parameter${parameterName}`);
    }
    expect(policies).not.toMatch(/parameter\/wayfinder\/production\/\*/);
    expect(policies).not.toMatch(/ssm:GetParameters?ByPath|ssm:\*/);
    expect(policies).not.toMatch(/s3:Delete|s3:\*/);
  });

  it('formats the data volume only when it has no filesystem', () => {
    const [instance] = Object.values(host.findResources('AWS::EC2::Instance'));
    const userData = JSON.stringify(instance.Properties.UserData);
    expect(userData).toContain('blkid \\"$device\\" || mkfs.ext4');
  });

  it('verifies the Compose download before installing it', () => {
    const [instance] = Object.values(host.findResources('AWS::EC2::Instance'));
    const userData = JSON.stringify(instance.Properties.UserData);
    expect(userData).toContain(`${CONFIG.compose.sha256}  `);
    expect(userData).toContain('sha256sum -c -');
  });

  it('recovers on a system check failure and reboots on an instance check failure', () => {
    const alarmActionsFor = (metricName: string): string => {
      const [alarm] = Object.values(
        host.findResources('AWS::CloudWatch::Alarm', {
          Properties: { MetricName: metricName },
        }),
      );
      return JSON.stringify(alarm.Properties.AlarmActions);
    };
    expect(alarmActionsFor('StatusCheckFailed_System')).toContain(
      ':ec2:recover',
    );
    expect(alarmActionsFor('StatusCheckFailed_Instance')).toContain(
      ':ec2:reboot',
    );
  });

  it('uses standard CPU credits so load cannot run up the bill', () => {
    host.hasResourceProperties('AWS::EC2::Instance', {
      CreditSpecification: { CPUCredits: 'standard' },
    });
  });
});

describe('the uptime stack', () => {
  it('checks the public HTTPS site and alarms when it is down', () => {
    uptime.hasResourceProperties('AWS::Route53::HealthCheck', {
      HealthCheckConfig: Match.objectLike({
        Type: 'HTTPS',
        FullyQualifiedDomainName: CONFIG.domain,
        EnableSNI: true,
      }),
    });
    uptime.hasResourceProperties('AWS::CloudWatch::Alarm', {
      Namespace: 'AWS/Route53',
      MetricName: 'HealthCheckStatus',
      TreatMissingData: 'breaching',
    });
  });
});
