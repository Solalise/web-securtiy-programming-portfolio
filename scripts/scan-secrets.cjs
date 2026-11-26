/* eslint-disable @typescript-eslint/no-require-imports -- Keep scanner payloads out of terminal/CI logs. */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const scope = process.argv[2];
const tool = path.join(root, '.security-tools', 'gitleaks', process.platform === 'win32' ? 'gitleaks.exe' : 'gitleaks');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'portfolio-secret-scan-'));
function git(args) { const result = spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }); if (result.error || result.status !== 0) throw Error('Git inspection failed.'); return result.stdout; }
try {
  if (!['files', 'history'].includes(scope)) throw Error('Expected files or history.');
  const executable = fs.existsSync(tool) ? tool : 'gitleaks';
  const version = spawnSync(executable, ['version'], { encoding: 'utf8' });
  if (version.error || version.status !== 0 || !/^v?8\.30\.1(?:\s|$)/.test(version.stdout.trim())) throw Error('Run npm run security:setup for pinned Gitleaks.');
  let source = root;
  if (scope === 'files') {
    source = path.join(temporary, 'files'); fs.mkdirSync(source);
    // Include tracked files and new non-ignored work, never ignored local env files.
    for (const name of new Set(git(['ls-files', '-z', '--cached', '--others', '--exclude-standard']).split('\0').filter(Boolean))) {
      const absolute = path.resolve(root, name);
      if (!absolute.startsWith(root + path.sep)) throw Error('Unsafe Git path.');
      if (!fs.existsSync(absolute)) continue;
      if (fs.lstatSync(absolute).isSymbolicLink()) throw Error('Review symlinks before scanning.');
      const target = path.join(source, name); fs.mkdirSync(path.dirname(target), { recursive: true }); fs.copyFileSync(absolute, target);
    }
  } else if (git(['rev-parse', '--is-shallow-repository']).trim() !== 'false') throw Error('History scan requires full Git history (fetch-depth: 0).');
  const report = path.join(temporary, 'findings.json');
  const args = [scope === 'files' ? 'dir' : 'git', source, '--config', path.join(root, '.gitleaks.toml'), '--redact=100', '--no-banner', '--log-level=error', '--ignore-gitleaks-allow', '--report-format=json', '--report-path', report, ...(scope === 'history' ? ['--log-opts=--all --full-history'] : [])];
  const result = spawnSync(executable, args, { cwd: root, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, timeout: 120000 });
  // Do not print stdout, stderr, Match, Secret, commit messages or raw reports.
  if (!fs.existsSync(report)) throw Error('Scanner report unavailable.');
  {
    const findings = JSON.parse(fs.readFileSync(report, 'utf8'));
    if (!Array.isArray(findings)) throw Error('Invalid scanner report.');
    for (const item of findings) console.error(JSON.stringify({ file: path.relative(source, path.resolve(source, item.File)), line: item.StartLine, rule: item.RuleID, needsReview: true }));
    if (findings.length) { console.error(`${scope}: ${findings.length} potential secrets require review and possible rotation.`); process.exitCode = 1; }
  }
  if (result.error || result.status !== 0) { console.error(`${scope}: secret scan FAILED (findings or tool failure); not passed.`); process.exitCode = 1; }
  else if (!process.exitCode) console.log(`${scope}: pinned Gitleaks scan passed.`);
} catch { console.error('Secret scan could not complete. Check pinned tool installation, Git history and configuration; not passed.'); process.exitCode = 1; }
finally {
  if (path.dirname(temporary) !== path.resolve(os.tmpdir()) || !path.basename(temporary).startsWith('portfolio-secret-scan-')) throw Error('Unsafe temporary directory.');
  fs.rmSync(temporary, { recursive: true, force: true });
}
