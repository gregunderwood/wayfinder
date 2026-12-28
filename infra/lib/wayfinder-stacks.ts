import type { App } from 'aws-cdk-lib';
import { createNuwaStacks, type NuwaStacks } from 'nuwa';
import { CONFIG } from './config';

export function createWayfinderStacks(app: App): NuwaStacks {
  return createNuwaStacks(app, CONFIG);
}
