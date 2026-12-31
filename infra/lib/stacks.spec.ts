import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import type { NuwaStacks } from 'nuwa';
import pinnedLookups from '../cdk.context.json';
import cdkSettings from '../cdk.json';
import { CONFIG } from './config';
import { createWayfinderStacks } from './wayfinder-stacks';

interface DeployedResource {
  type: string;
  logicalId: string;
  // Settings that make CloudFormation replace the resource; undefined where production leaves one unset.
  replacedWhenChanged: Record<string, unknown>;
}

// Written out rather than read from CONFIG, so a changed setting fails here before it reaches production.
const DEPLOYED_FOUNDATION: DeployedResource[] = [
  {
    type: 'AWS::Route53::HostedZone',
    logicalId: 'ZoneA5DE4B68',
    replacedWhenChanged: {
      Name: 'underwoodstyles.ca.',
      DelegationSetId: undefined,
    },
  },
  {
    type: 'AWS::EC2::EIP',
    logicalId: 'WebIp',
    replacedWhenChanged: {
      Address: undefined,
      IpamPoolId: undefined,
      NetworkBorderGroup: undefined,
      TransferAddress: undefined,
    },
  },
  {
    type: 'AWS::EC2::Volume',
    logicalId: 'DataVolume175940C2',
    replacedWhenChanged: {
      AvailabilityZone: 'ca-central-1a',
      AvailabilityZoneId: undefined,
      Encrypted: true,
      KmsKeyId: undefined,
      SnapshotId: undefined,
    },
  },
  {
    type: 'AWS::S3::Bucket',
    logicalId: 'BackupBucket26B8E51C',
    replacedWhenChanged: {
      BucketName: 'wayfinder-backups-742188596859',
      BucketNamePrefix: undefined,
      BucketNamespace: undefined,
    },
  },
  {
    type: 'AWS::ECR::Repository',
    logicalId: 'WebRepository0EB245C6',
    replacedWhenChanged: {
      RepositoryName: 'wayfinder/web',
      EncryptionConfiguration: undefined,
    },
  },
  {
    type: 'AWS::ECR::Repository',
    logicalId: 'ApiRepositoryB8378B43',
    replacedWhenChanged: {
      RepositoryName: 'wayfinder/api',
      EncryptionConfiguration: undefined,
    },
  },
  {
    type: 'AWS::IAM::OIDCProvider',
    logicalId: 'GitHubOidcA2A496A3',
    replacedWhenChanged: { Url: 'https://token.actions.githubusercontent.com' },
  },
  describeAlertsTopic('wayfinder-alerts'),
];

const DEPLOYED_HOST: DeployedResource[] = [
  {
    type: 'AWS::EC2::VPC',
    logicalId: 'Vpc8378EB38',
    replacedWhenChanged: {
      CidrBlock: '10.40.0.0/24',
      InstanceTenancy: 'default',
      Ipv4IpamPoolId: undefined,
      Ipv4NetmaskLength: undefined,
      VpcEncryptionControl: undefined,
    },
  },
  {
    type: 'AWS::EC2::Subnet',
    logicalId: 'VpcpublicSubnet1Subnet2BB74ED7',
    replacedWhenChanged: {
      AvailabilityZone: 'ca-central-1a',
      AvailabilityZoneId: undefined,
      CidrBlock: '10.40.0.0/26',
      Ipv4IpamPoolId: undefined,
      Ipv4NetmaskLength: undefined,
      Ipv6IpamPoolId: undefined,
      Ipv6Native: undefined,
      Ipv6NetmaskLength: undefined,
      OutpostArn: undefined,
      VpcId: { Ref: 'Vpc8378EB38' },
    },
  },
  {
    // Any change makes a new template version, and a new version replaces the instance.
    type: 'AWS::EC2::LaunchTemplate',
    logicalId: 'WebLaunchTemplate8B4FCA1B',
    replacedWhenChanged: {
      LaunchTemplateName: 'WayfinderHostWebLaunchTemplateD0E6F5C8',
      LaunchTemplateData: {
        MetadataOptions: { HttpPutResponseHopLimit: 1, HttpTokens: 'required' },
      },
    },
  },
  {
    // The ID ends in a hash of the user data, so a changed boot script fails here too.
    type: 'AWS::EC2::Instance',
    logicalId: 'Web3C8945DB1a6a90626a3b9442',
    replacedWhenChanged: {
      AvailabilityZone: 'ca-central-1a',
      AvailabilityZoneId: undefined,
      BlockDeviceMappings: [
        {
          DeviceName: '/dev/xvda',
          Ebs: { Encrypted: true, VolumeSize: 20, VolumeType: 'gp3' },
        },
      ],
      CpuOptions: undefined,
      EnclaveOptions: undefined,
      HibernationOptions: undefined,
      HostId: undefined,
      HostResourceGroupArn: undefined,
      ImageId: 'ami-03ab98d4df659a7bd',
      Ipv6AddressCount: undefined,
      Ipv6Addresses: undefined,
      KeyName: undefined,
      LaunchTemplate: {
        LaunchTemplateName: 'WayfinderHostWebLaunchTemplateD0E6F5C8',
        Version: {
          'Fn::GetAtt': ['WebLaunchTemplate8B4FCA1B', 'LatestVersionNumber'],
        },
      },
      LicenseSpecifications: undefined,
      NetworkInterfaces: undefined,
      PlacementGroupName: undefined,
      PrivateIpAddress: undefined,
      SecurityGroups: undefined,
      SubnetId: { Ref: 'VpcpublicSubnet1Subnet2BB74ED7' },
      Tenancy: undefined,
    },
  },
];

const DEPLOYED_UPTIME = [describeAlertsTopic('wayfinder-uptime-alerts')];

// The email subscriptions are added from the CLI, so a replaced topic would lose them.
function describeAlertsTopic(topicName: string): DeployedResource {
  return {
    type: 'AWS::SNS::Topic',
    logicalId: 'Alerts91F83244',
    replacedWhenChanged: { TopicName: topicName, FifoTopic: undefined },
  };
}

function createStacksAsDeployed(): NuwaStacks {
  // The feature flags and pinned AMI a deploy uses, so the resource IDs here are production's.
  const app = new App({
    context: { ...cdkSettings.context, ...pinnedLookups },
  });
  return createWayfinderStacks(app);
}

function expectNoReplacement(
  template: Template,
  deployedResources: DeployedResource[],
  { type, logicalId, replacedWhenChanged }: DeployedResource,
): void {
  const synthesizedResources = template.findResources(type);
  const deployedLogicalIds = deployedResources
    .filter((deployedResource) => deployedResource.type === type)
    .map((deployedResource) => deployedResource.logicalId);
  expect(Object.keys(synthesizedResources)).toEqual(deployedLogicalIds);

  const { Properties: synthesizedSettings } = synthesizedResources[logicalId];
  const synthesizedReplacingSettings = Object.fromEntries(
    Object.keys(replacedWhenChanged).map((settingName) => [
      settingName,
      synthesizedSettings[settingName],
    ]),
  );
  expect(synthesizedReplacingSettings).toEqual(replacedWhenChanged);
}

const stacks = createStacksAsDeployed();
const foundation = Template.fromStack(stacks.foundation);
const host = Template.fromStack(stacks.host);
const uptime = Template.fromStack(stacks.uptime);

describe('what a deploy must never replace by accident', () => {
  it('keeps each stack under its deployed name, account and region', () => {
    const stackIdentities = Object.values(stacks).map(
      ({ stackName, account, region }) => `${stackName} ${account} ${region}`,
    );
    expect(stackIdentities).toEqual([
      'WayfinderFoundation 742188596859 ca-central-1',
      'WayfinderHost 742188596859 ca-central-1',
      'WayfinderUptime 742188596859 us-east-1',
    ]);
  });

  it.each(DEPLOYED_FOUNDATION)(
    'does not replace $type $logicalId',
    (deployedResource) => {
      expectNoReplacement(foundation, DEPLOYED_FOUNDATION, deployedResource);
    },
  );

  it.each(DEPLOYED_HOST)(
    'does not replace $type $logicalId',
    (deployedResource) => {
      expectNoReplacement(host, DEPLOYED_HOST, deployedResource);
    },
  );

  it.each(DEPLOYED_UPTIME)(
    'does not replace $type $logicalId in the uptime stack',
    (deployedResource) => {
      expectNoReplacement(uptime, DEPLOYED_UPTIME, deployedResource);
    },
  );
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
      LaunchTemplateData: {
        MetadataOptions: { HttpPutResponseHopLimit: 1, HttpTokens: 'required' },
      },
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
