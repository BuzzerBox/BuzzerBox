import {appendFileSync, existsSync, readFileSync} from 'node:fs';

const env = process.env;
const report = new URL('./artifacts/results.json', import.meta.url);
const lines = [`## Playwright · ${env.SUITE}`, ''];

function listFailures(suites) {
  for (const suite of suites) {
    for (const spec of suite.specs) {
      if (!spec.tests.some(test => test.status === 'unexpected')) continue;
      const id = spec.title.match(/^\[(CE\d+)\] /)?.[1];
      const path = `docs/tests/client/e2e/${id}.md`;
      const url = `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/blob/${env.GITHUB_SHA}/${path}`;
      const title = spec.title.replace(/[\r\n`]/g, ' ');
      lines.push(id && existsSync(path)
        ? `- [${id}](${url}) \`${title.slice(id.length + 3)}\``
        : `- \`${title}\``);
    }
    listFailures(suite.suites ?? []);
  }
}

if (existsSync(report)) {
  const {stats, suites} = JSON.parse(readFileSync(report, 'utf8'));
  lines.push(`**${stats.expected} passed** · **${stats.unexpected} failed** · ${stats.skipped} skipped · ${stats.flaky} flaky · ${(stats.duration / 1000).toFixed(1)} s`, '');
  if (stats.unexpected) {
    lines.push('### Failed tests', '');
    listFailures(suites);
  }
  if (env.TEST_RESULT === 'failure' && !stats.unexpected) {
    lines.push('The test step failed outside an assertion. Check the Compose logs and workflow steps.');
  }
} else {
  const phase = env.BUILD_RESULT === 'success' ? 'Compose or Playwright' : 'Setup or image build';
  lines.push(`${phase} ended before the report was available. See the workflow logs.`);
  if (env.TEST_RESULT === 'success') process.exitCode = 1;
}

if (env.ARTIFACT_URL) {
  lines.push('', `[Download diagnostics](${env.ARTIFACT_URL}) · ${env.RETENTION_DAYS} days`);
}
appendFileSync(env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
