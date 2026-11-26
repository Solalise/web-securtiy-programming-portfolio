/* eslint-disable @typescript-eslint/no-require-imports -- Explicit offline-to-DB import CLI. */
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');

// No environment or DB is touched unless the operator explicitly supplies --apply.
if (!process.argv.includes('--apply')) {
  console.log('No changes. To import the four original posts: node scripts/import-devlogs.cjs --apply --admin-id <existing-admin-objectid>');
} else {
  const ts = require('typescript');
  const load = relative => {
    const filename = path.resolve(__dirname, '..', relative);
    const instance = new Module(filename, module);
    instance.filename = filename; instance.paths = Module._nodeModulePaths(path.dirname(filename));
    const original = instance.require.bind(instance);
    instance.require = name => name === 'server-only' ? {} : name.startsWith('@/') ? load(name.slice(2) + '.ts') : original(name);
    instance._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, filename);
    return instance.exports;
  };
  const mongoose = require('mongoose');
  (async () => {
    const adminId = process.argv[process.argv.indexOf('--admin-id') + 1];
    if (!/^[a-f0-9]{24}$/i.test(adminId || '')) throw Error('Invalid arguments');
    try { process.loadEnvFile('.env.local'); } catch (error) { if (error.code !== 'ENOENT') throw Error('Environment unavailable'); }
    await mongoose.connect(load('lib/server-env.ts').getMongoUri());
    const Admin = load('models/AdminUser.ts').default;
    if (!await Admin.exists({ _id: adminId, role: 'admin' })) throw Error('Administrator verification failed');
    const Post = load('models/Post.ts').default;
    await Post.init();
    const result = await load('lib/post-import.ts').importLegacyPosts(Post, adminId);
    console.log(`Import finished. Inserted: ${result.inserted}; preserved existing records: ${result.preserved}.`);
  })().catch(() => { console.error('Import failed. Check arguments, environment, DB connectivity and indexes. No existing posts are overwritten.'); process.exitCode = 1; }).finally(async () => { await mongoose.disconnect(); });
}
