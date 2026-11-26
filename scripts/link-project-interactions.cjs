/* eslint-disable @typescript-eslint/no-require-imports -- Explicit reviewed legacy-link CLI. */
if (!process.argv.includes('--apply')) {
  console.log('No DB access. Review a JSON manifest of {kind: like|comment, recordId, projectId, expectedSlug, createdAt: ISO timestamp}. Then run with --apply --manifest <file> --admin-id <existing-admin-objectid>. Unknown ownership is never changed.');
} else {
  const fs = require('node:fs'), path = require('node:path'), Module = require('node:module'), ts = require('typescript'), mongoose = require('mongoose');
  const load = relative => { const file = path.resolve(__dirname, '..', relative); const instance = new Module(file, module); instance.filename = file; instance.paths = Module._nodeModulePaths(path.dirname(file)); const original = instance.require.bind(instance); instance.require = name => name === 'server-only' ? {} : name.startsWith('@/') ? load(name.slice(2) + '.ts') : original(name); instance._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, file); return instance.exports; };
  (async () => {
    const adminId = process.argv[process.argv.indexOf('--admin-id') + 1], filename = process.argv[process.argv.indexOf('--manifest') + 1];
    if (!/^[a-f0-9]{24}$/i.test(adminId || '') || !filename) throw Error('Invalid arguments');
    const raw = fs.readFileSync(filename, 'utf8'); if (raw.length > 500000) throw Error('Manifest too large');
    const manifest = JSON.parse(raw); if (!Array.isArray(manifest) || manifest.length > 1000) throw Error('Invalid manifest');
    try { process.loadEnvFile('.env.local'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    await mongoose.connect(load('lib/server-env.ts').getMongoUri());
    if (!await load('models/AdminUser.ts').default.exists({ _id: adminId, role: 'admin' })) throw Error('Admin verification failed');
    const Project = load('models/Project.ts').default, Like = load('models/ProjectLike.ts').default, Comment = load('models/ProjectComment.ts').default;
    await Promise.all([Like.init(), Comment.init()]);
    const operations = [];
    // Validate the complete reviewed manifest before starting any updates.
    for (const row of manifest) {
      if (!row || !['like', 'comment'].includes(row.kind) || Object.keys(row).sort().join() !== 'createdAt,expectedSlug,kind,projectId,recordId' || !/^[a-f0-9]{24}$/i.test(row.recordId) || !/^[a-f0-9]{24}$/i.test(row.projectId)) throw Error('Invalid manifest row');
      const model = row.kind === 'like' ? Like : Comment;
      const [record, project] = await Promise.all([model.findById(row.recordId).lean().exec(), Project.findById(row.projectId).lean().exec()]);
      if (!record || !project) throw Error('Missing record');
      const operation = load('lib/interaction-migration.ts').approvedLegacyLink(record, project, row);
      if (operation) operations.push({ model, operation });
    }
    for (const { model, operation } of operations) await model.updateOne(operation.filter, operation.update, { runValidators: true, timestamps: false });
    console.log(`Completed reviewed links: ${operations.length}. Existing author identities and text were preserved.`);
  })().catch(() => { console.error('Linking failed. Check the reviewed manifest, chronology, DB and unique indexes. No automatic ownership assignment or deletion is performed; inspect progress before retrying.'); process.exitCode = 1; }).finally(async () => { await mongoose.disconnect(); });
}
