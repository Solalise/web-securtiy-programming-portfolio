/* eslint-disable @typescript-eslint/no-require-imports -- Verified official CLI, no npm dependency installation. */
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const version = '8.30.1';
const releases = {
  linux: { file: `gitleaks_${version}_linux_x64.tar.gz`, sha256: '551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb' },
  win32: { file: `gitleaks_${version}_windows_x64.zip`, sha256: 'd29144deff3a68aa93ced33dddf84b7fdc26070add4aa0f4513094c8332afc4e' },
};
async function install() {
  const release = releases[process.platform];
  if (!release || process.arch !== 'x64') throw Error('Use the official release for this platform.');
  const directory = path.resolve(__dirname, '..', '.security-tools', 'gitleaks');
  fs.mkdirSync(directory, { recursive: true });
  const response = await fetch(`https://github.com/gitleaks/gitleaks/releases/download/v${version}/${release.file}`, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw Error('Official download unavailable.');
  const chunks = []; let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > 50 * 1024 * 1024) throw Error('Release size limit.');
    chunks.push(chunk);
  }
  const data = Buffer.concat(chunks);
  if (createHash('sha256').update(data).digest('hex') !== release.sha256) throw Error('Release checksum mismatch.');
  const archive = path.join(directory, release.file);
  fs.writeFileSync(archive, data);
  const result = process.platform === 'win32'
    ? spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'Expand-Archive -LiteralPath $env:PORTFOLIO_ARCHIVE -DestinationPath $env:PORTFOLIO_TOOL_DIR -Force'], { env: { ...process.env, PORTFOLIO_ARCHIVE: archive, PORTFOLIO_TOOL_DIR: directory }, stdio: 'pipe' })
    : spawnSync('tar', ['-xzf', archive, '-C', directory, 'gitleaks'], { stdio: 'pipe' });
  fs.unlinkSync(archive);
  if (result.error || result.status !== 0) throw Error('Extraction failed.');
  console.log(`Verified official Gitleaks ${version} installed locally in .security-tools/gitleaks.`);
}
install().catch(() => { console.error('Gitleaks setup failed; scanning has NOT passed. Check official release access, checksum and extraction tools.'); process.exitCode = 1; });
