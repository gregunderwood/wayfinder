// Usage: node check-deploy-condition.mjs [<workflow file>]: fails unless every job in the deploy workflow
// runs only when dispatched by hand, or after a successful CI run of a push to this repository.
import { readFileSync } from 'node:fs';
import yaml from 'js-yaml';

const DEFAULT_WORKFLOW_PATH = '.github/workflows/deploy.yml';
const REQUIRED_CONDITION = [
  "github.event_name == 'workflow_dispatch' ||",
  "(github.event.workflow_run.conclusion == 'success' &&",
  "github.event.workflow_run.event == 'push' &&",
  'github.event.workflow_run.head_repository.full_name == github.repository)',
].join(' ');

const workflowPath = process.argv[2] ?? DEFAULT_WORKFLOW_PATH;
const unguardedJobs = findUnguardedJobs(readJobs(workflowPath));
if (unguardedJobs.length > 0) {
  console.error(
    `${workflowPath}: only a push to this repository deploys, so these jobs need the condition below: ${unguardedJobs.join(', ')}\n${REQUIRED_CONDITION}`,
  );
  process.exit(1);
}
console.log(`${workflowPath}: only a push to this repository deploys`);

function readJobs(path) {
  const { jobs } = yaml.load(readFileSync(path, 'utf8'));
  return Object.entries(jobs);
}

function findUnguardedJobs(jobs) {
  return jobs
    .filter(([, job]) => !hasRequiredCondition(job))
    .map(([jobName]) => jobName);
}

function hasRequiredCondition(job) {
  return collapseWhitespace(job.if ?? '') === REQUIRED_CONDITION;
}

function collapseWhitespace(text) {
  return String(text).trim().replace(/\s+/g, ' ');
}
