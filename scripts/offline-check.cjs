/* eslint-disable @typescript-eslint/no-require-imports -- Cross-platform offline check runner. */
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const guard = path.join(__dirname, 'offline-guard.cjs');
const env = { ...process.env,
  AUTH_SECRET: 'offline-verification-only-never-use-for-authentication-2026',
  CONTACT_ACCESS_SECRET: 'offline-contact-access-only-never-use-in-production-2026',
  CONTACT_RATE_LIMIT_SECRET: 'offline-rate-limit-only-never-use-in-production-2026',
  MONGODB_URI: 'mongodb://127.0.0.1:1/offline_disabled',
  AUTH_URL: 'http://localhost:3000', ADMIN_EMAIL: 'offline@example.invalid',
  ADMIN_PASSWORD: 'offline-only-not-a-real-account', ADMIN_NAME: 'Offline verification',
  TRUST_PROXY_HEADERS: 'false', NEXT_TELEMETRY_DISABLED: '1',
  NODE_OPTIONS: [process.env.NODE_OPTIONS, `--require=${JSON.stringify(guard)}`].filter(Boolean).join(' '),
};
function run(file, args = []) {
  const result = spawnSync(process.execPath, [file, ...args], { cwd: root, env, stdio: 'inherit' });
  if (result.error || result.status !== 0) { console.error('Offline check failed.'); process.exit(result.status || 1); }
}
const typecheck = () => { run(require.resolve('next/dist/bin/next'), ['typegen']); run(require.resolve('typescript/bin/tsc'), ['--noEmit', '--incremental', 'false']); };
const test = () => { run(path.join(__dirname, 'security-checks.cjs')); run(path.join(__dirname, 'automation-checks.cjs')); };
const build = () => run(require.resolve('next/dist/bin/next'), ['build']);
switch (process.argv[2]) {
  case 'typecheck': typecheck(); break;
  case 'test': test(); break;
  case 'automation': run(path.join(__dirname, 'automation-checks.cjs')); break;
  case 'build': build(); break;
  case 'verify': typecheck(); run(path.join(path.dirname(require.resolve('eslint/package.json')), 'bin', 'eslint.js')); test(); build(); break;
  default: console.error('Expected typecheck, test, automation, build or verify.'); process.exitCode = 1;
}
