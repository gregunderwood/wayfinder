import { App } from 'aws-cdk-lib';
import { checkWithCdkNag } from 'nuwa';
import { createWayfinderStacks } from '../lib/wayfinder-stacks';

const app = new App();
createWayfinderStacks(app);
checkWithCdkNag(app);
