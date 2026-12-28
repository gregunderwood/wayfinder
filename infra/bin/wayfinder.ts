import { App } from 'aws-cdk-lib';
import { checkWithCdkNag, createNuwaStacks } from 'nuwa';
import { CONFIG } from '../lib/config';

const app = new App();
createNuwaStacks(app, CONFIG);
checkWithCdkNag(app);
