/* eslint-disable @typescript-eslint/no-require-imports -- Safe npm audit summary, no raw registry errors. */
const { spawnSync } = require('node:child_process');
const scope = process.argv[2] || 'all';
if (!['all', 'production', 'development'].includes(scope) || !process.env.npm_execpath) {
  console.error('Use npm run audit:dependencies, audit:production or audit:development.'); process.exit(1);
}
const args = [process.env.npm_execpath, 'audit', '--json', '--package-lock-only', '--ignore-scripts', '--audit-level=high', ...(scope === 'production' ? ['--omit=dev'] : [])];
const result = spawnSync(process.execPath, args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, timeout: 90000 });
try {
  if (result.error || ![0, 1].includes(result.status)) throw Error('Audit unavailable.');
  const report = JSON.parse(result.stdout);
  if (report.error || !report.metadata?.vulnerabilities || !report.vulnerabilities) throw Error('Audit unavailable.');
  const lock = require('../package-lock.json');
  const packages = Object.values(report.vulnerabilities).filter(item => scope !== 'development' || item.nodes.some(node => lock.packages[node]?.dev === true));
  // npm has no dev-only audit mode: select packages marked dev in the full audit.
  const counts = { info: 0, low: 0, moderate: 0, high: 0, critical: 0 };
  for (const item of packages) {
    counts[item.severity]++;
    console.log(JSON.stringify({ package: item.name, severity: item.severity, direct: item.isDirect, range: item.range, fix: item.fixAvailable, paths: item.nodes.filter(node => scope !== 'development' || lock.packages[node]?.dev === true), advisories: item.via.filter(via => typeof via !== 'string').map(via => ({ title: via.title, url: via.url, range: via.range })) }));
  }
  console.log(JSON.stringify({ scope, counts, total: packages.length, policy: 'high/critical fail; low/moderate require review' }));
  if (counts.high || counts.critical) process.exitCode = 1;
} catch { console.error('Dependency audit could not complete; vulnerability count is UNKNOWN, not zero.'); process.exitCode = 1; }
