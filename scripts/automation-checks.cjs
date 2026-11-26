/* eslint-disable @typescript-eslint/no-require-imports -- Test automation without live DB or registry requests. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Module = require('node:module');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('workflow parses as YAML and uses main push, PR and manual triggers with read-only permissions', () => {
  const workflow = require('js-yaml').load(read('.github/workflows/security.yml'));
  assert.deepEqual(workflow.on.push.branches, ['main']); assert.ok(Object.hasOwn(workflow.on, 'pull_request')); assert.ok(Object.hasOwn(workflow.on, 'workflow_dispatch'));
  assert.equal(Object.hasOwn(workflow.on, 'pull_request_target'), false); assert.deepEqual(workflow.permissions, { contents: 'read' });
  assert.equal(workflow.jobs.secrets.steps[0].with['fetch-depth'], 0);
  for (const job of Object.values(workflow.jobs)) for (const step of job.steps) {
    if (step.uses) assert.match(step.uses, /^actions\/(checkout|setup-node)@[a-f0-9]{40}$/);
    assert.equal(Boolean(step['continue-on-error']), false);
    if (step.uses?.startsWith('actions/checkout')) assert.equal(step.with['persist-credentials'], false);
    if (step.run) assert.equal(step.run.includes('${{'), false);
  }
  const raw = read('.github/workflows/security.yml'); assert.equal(/\$\{\{\s*secrets\./.test(raw), false); assert.equal(raw.includes('|| true'), false);
  for (const command of ['npm ci', 'npm run typecheck', 'npm run lint', 'npm run test:security', 'npm run build:check', 'npm run audit:dependencies']) assert.ok(raw.includes(command));
});

test('offline preload rejects Mongoose singleton, alternate instances, connections and MongoClient before network access', async () => {
  require('./offline-guard.cjs');
  const mongoose = require('mongoose'); const { MongoClient } = Module.createRequire(require.resolve('mongoose'))('mongodb');
  const uri = 'mongodb://127.0.0.1:1/offline_disabled';
  await assert.rejects(mongoose.connect(uri), /disabled during offline/);
  await assert.rejects(new mongoose.Mongoose().connect(uri), /disabled during offline/);
  assert.throws(() => mongoose.createConnection(uri), /disabled during offline/);
  await assert.rejects(new mongoose.Connection(mongoose).openUri(uri), /disabled during offline/);
  await assert.rejects(new MongoClient(uri).connect(), /disabled during offline/);
  await assert.rejects(MongoClient.connect(uri), /disabled during offline/);
});

test('offline runner supplies only dedicated test credentials, inherits preload into children and preserves deploy build', () => {
  assert.ok(process.env.AUTH_SECRET.startsWith('offline-verification-only-'));
  assert.equal(process.env.MONGODB_URI, 'mongodb://127.0.0.1:1/offline_disabled');
  assert.ok(process.env.NODE_OPTIONS.includes('offline-guard.cjs'));
  const pkg = JSON.parse(read('package.json'));
  assert.ok(pkg.scripts.build.includes('next build')); assert.ok(pkg.scripts['build:check'].includes('offline-check.cjs'));
  assert.ok(pkg.scripts['test:security'].includes('offline-check.cjs')); assert.ok(pkg.scripts.verify.includes('offline-check.cjs'));
  assert.equal(read('.node-version').trim(), '24.14.0');
});

function auditDouble(scope, report, status = 0, error) {
  const output = [], calls = []; const processDouble = { argv: ['node', 'audit', scope], env: { npm_execpath: 'npm-cli.cjs' }, execPath: process.execPath, exitCode: 0, exit: code => { throw Error(`exit:${code}`); } };
  vm.runInNewContext(read('scripts/audit-dependencies.cjs'), { process: processDouble, console: { log: value => output.push(value), error: value => output.push(value) }, require: name => {
    if (name === 'node:child_process') return { spawnSync: (...args) => { calls.push(args); return { status, error, stdout: JSON.stringify(report), stderr: 'PRIVATE_REGISTRY_TOKEN' }; } };
    if (name === '../package-lock.json') return { packages: { 'node_modules/tool': { dev: true }, 'node_modules/runtime': {} } };
    throw Error('Unexpected audit dependency');
  } });
  return { output, calls, code: processDouble.exitCode };
}
test('audit gates high and critical while reporting lower levels, and never prints raw registry errors or credentials', () => {
  for (const severity of ['low', 'moderate', 'high', 'critical']) {
    const result = auditDouble('all', { metadata: { vulnerabilities: { [severity]: 1 } }, vulnerabilities: { runtime: { name: 'runtime', severity, isDirect: true, nodes: ['node_modules/runtime'], via: [], range: '<1.0.1', fixAvailable: true } } }, 1);
    assert.equal(result.code, ['high', 'critical'].includes(severity) ? 1 : 0); assert.equal(result.output.join('').includes('PRIVATE_REGISTRY_TOKEN'), false); assert.ok(result.calls[0][1].includes('--ignore-scripts')); assert.ok(result.calls[0][1].includes('--package-lock-only'));
  }
  for (const [report, status, error] of [[{ error: { summary: 'PRIVATE_SECRET' } }, 1], [{}, 0], [{}, null, Error('PRIVATE_SECRET')]]) {
    const result = auditDouble('all', report, status, error); assert.equal(result.code, 1); assert.ok(result.output.join('').includes('UNKNOWN')); assert.equal(result.output.join('').includes('PRIVATE_SECRET'), false);
  }
});
test('production audit uses omit=dev; development report explicitly selects only lockfile dev nodes', () => {
  const report = { metadata: { vulnerabilities: { high: 2 } }, vulnerabilities: Object.fromEntries(['runtime', 'tool'].map(name => [name, { name, severity: 'high', nodes: [`node_modules/${name}`], via: [], isDirect: false, fixAvailable: false }])) };
  assert.ok(auditDouble('production', report, 1).calls[0][1].includes('--omit=dev'));
  const result = auditDouble('development', report, 1); assert.equal(JSON.parse(result.output.at(-1)).total, 1); assert.equal(result.output.some(value => value.includes('"package":"runtime"')), false);
});

test('secret scanning uses full history and tracked/new snapshots, redacts raw reports and never bypasses whole folders', () => {
  const source = read('scripts/scan-secrets.cjs');
  for (const flag of ['--redact=100', '--ignore-gitleaks-allow', '--log-opts=--all --full-history', '--is-shallow-repository', '--cached', '--others', '--exclude-standard']) assert.ok(source.includes(flag));
  assert.equal(source.includes('console.log(result.stdout)'), false); assert.equal(source.includes('console.error(result.stderr)'), false);
  const config = read('.gitleaks.toml'); assert.ok(config.includes('useDefault = true')); assert.equal(/^\s*paths\s*=/m.test(config), false);
  const installer = read('scripts/install-gitleaks.cjs'); assert.ok(installer.includes('createHash(\'sha256\')')); assert.ok(installer.includes('https://github.com/gitleaks/gitleaks/releases/download/'));
});

test('scanner failure or detection cannot be converted to a passed result and temporary sensitive reports are removed', () => {
  const source = read('scripts/scan-secrets.cjs'); const prints = [];
  function exercise({ status = 0, findings = [], missing = false, toolError } = {}) {
    const temp = path.join(root, 'portfolio-secret-scan-test'); let removed = false; const fake = { ...fs, mkdtempSync: () => temp, existsSync: file => !missing && (file.endsWith('findings.json') || file.includes('.security-tools')), readFileSync: () => JSON.stringify(findings), rmSync: () => { removed = true; } };
    const proc = { argv: ['node', 'scan', 'history'], platform: process.platform, exitCode: 0 };
    vm.runInNewContext(source, { __dirname: path.join(root, 'scripts'), process: proc, console: { log: value => prints.push(value), error: value => prints.push(value) }, require: name => {
      if (name === 'node:fs') return fake;
      if (name === 'node:os') return { tmpdir: () => root };
      if (name === 'node:child_process') return { spawnSync: (command, args) => command === 'git' ? { status: 0, stdout: 'false' } : args[0] === 'version' ? { status: 0, stdout: '8.30.1' } : { status, error: toolError, stdout: 'PRIVATE_SECRET', stderr: 'PRIVATE_SECRET' } };
      return require(name);
    } });
    assert.equal(removed, true); return proc.exitCode;
  }
  assert.equal(exercise({ findings: [{ File: 'source.ts', StartLine: 1, RuleID: 'test-rule', Secret: 'PRIVATE_SECRET', Match: 'PRIVATE_SECRET' }], status: 1 }), 1);
  assert.equal(exercise({ missing: true, status: null, toolError: Error('PRIVATE_SECRET') }), 1);
  assert.equal(exercise(), 0); assert.equal(prints.join('').includes('PRIVATE_SECRET'), false);
});

test('security policy and PR checklist describe real scope, N/A, failure policy and residual deployment limitations', () => {
  const policy = read('SECURITY.md'), template = read('.github/pull_request_template.md');
  for (const term of ['high/critical', 'Report-Only', 'v1', 'v2', 'Rulesets', 'TTL', 'CSRF', 'npm run verify']) assert.ok(policy.includes(term));
  assert.ok(template.includes('N/A')); assert.ok(template.includes('소유권')); assert.ok(template.includes('미검증')); assert.equal(/\[x\]/i.test(template), false);
});
