/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS test harness loads TypeScript with isolated boundaries. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

// Transpile real application modules, injecting DB/auth boundaries to avoid live writes.
function load(relative, mocks = {}) {
  let filename = path.resolve(__dirname, '..', relative);
  if (!fs.existsSync(filename) && filename.endsWith('.ts') && fs.existsSync(filename + 'x')) filename += 'x';
  const instance = new Module(filename, module);
  instance.filename = filename;
  instance.paths = Module._nodeModulePaths(path.dirname(filename));
  const original = instance.require.bind(instance);
  instance.require = name => {
    if (Object.hasOwn(mocks, name)) return mocks[name];
    if (name === '@/lib/security-events') return { recordSecurityEvent: async () => ({ stored: false, reason: 'unavailable' }), recordAdminMutation: async () => ({ stored: false, reason: 'unavailable' }), securityFingerprint: value => require('node:crypto').createHash('sha256').update(String(value)).digest('hex') };
    if (name === '@/lib/member-session') return { ...load('lib/member-session.ts', { '@/models/User': {}, '@/lib/mongodb': {} }), currentMemberSession: async () => ({}) };
    if (name === '@/lib/content-interactions') return { ownContentLikes: async () => ({ total: 0, items: [] }), commentActivity: async () => ({ total: 0, items: [] }) };
    if (name === '@/components/InteractionControls' || name === '@/components/ContentComments') return () => null;
    if (name === '@/components/BookmarkButton') return () => null;
    if (name === '@/lib/mongodb') return { connectDB: async () => { throw Error('Live database access is disabled in tests.'); } };
    if (name === 'server-only') return {};
    if (name.startsWith('@/')) return load(name.slice(2) + '.ts', mocks);
    if (name.startsWith('.')) return load(path.relative(path.resolve(__dirname, '..'), path.resolve(path.dirname(filename), name + '.ts')), mocks);
    return original(name);
  };
  instance._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, filename);
  return instance.exports;
}
const { parseCaseStudy, isSafeUrl } = load('lib/case-study.ts');
const empty = { developmentSteps: [], problemRecords: [], securityChecks: [] };
const parse = value => parseCaseStudy(JSON.stringify(value));

test('source-reviewed project metadata corrects only public RepoTutor stack without mutating stored content or identity', async () => {
  const source = load('data/projects.ts').projects.find(project => project.id === 'repotutor');
  const doc = { ...source, _id: testUserId, slug: 'repotutor', techStack: ['MongoDB'], createdAt: new Date(0), updatedAt: new Date(0), published: true };
  const before = structuredClone(doc);
  const service = load('lib/projects.ts', { '@/lib/mongodb': { connectDB: async () => {} }, '@/lib/require-admin': { requireAdmin: async () => adminSession }, '@/models/Project': { findOne: filter => ({ exec: async () => doc.published !== false && filter.slug === doc.slug ? doc : null }), findById: () => ({ exec: async () => doc }) } });
  const project = await service.getProject('repotutor');
  assert.ok(project.techStack.includes('Prisma')); assert.ok(project.techStack.includes('PostgreSQL')); assert.equal(project.techStack.includes('MongoDB'), false); assert.equal(project.bookmarkId, testUserId);
  assert.deepEqual((await service.getAdminProject(testUserId)).techStack, ['MongoDB']); assert.deepEqual(doc, before);
  doc.published = false; assert.equal(await service.getProject('repotutor'), null);
  assert.equal(await service.getProject('missing-source-project'), null);
});

test('case studies distinguish source implementation, unexecuted external tests and future work without invented metrics', () => {
  const { projectStudies } = load('data/project-studies.ts'); const repo = projectStudies.repotutor;
  assert.ok(repo.scope.includes('소스')); assert.ok(repo.limitations.some(note => note.includes('실행하지 않았습니다')));
  assert.ok(repo.security.some(item => item.description.includes('메모리 Map')));
  assert.ok(repo.future.length); assert.ok(repo.evidence.some(item => item.path === 'prisma/schema.prisma'));
  for (const issue of repo.issues) { assert.ok(issue.problem); assert.ok(issue.approach); assert.ok(issue.result); assert.ok(issue.evidence.length); }
  assert.equal(JSON.stringify(repo).includes('31→18'), false); assert.equal(JSON.stringify(repo).includes('40→17'), false);
  assert.equal(projectStudies.travelguard, undefined); // Unknown sources never get fabricated technical reviews.
});

test('case-study features and technology tables escape HTML and retain unreviewed original records without invented detail', () => {
  const React = require('react'), { renderToStaticMarkup } = require('react-dom/server');
  const view = load('components/ProjectStudyDetails.tsx');
  const project = { title: '<script>title</script>', techStack: ['<img src=x onerror=run()>'], features: ['Original feature: original description'] };
  const features = renderToStaticMarkup(React.createElement(view.StudyFeatures, { project }));
  assert.ok(features.includes('Original feature')); assert.ok(features.includes('original description'));
  const table = renderToStaticMarkup(React.createElement(view.StudyStack, { project }));
  assert.ok(table.includes('&lt;img')); assert.equal(table.includes('<img src=x'), false); assert.equal(table.includes('<script>'), false);
});

function securityRepository(initial = {}) {
  const state = { rows: new Map(), budgets: new Map(), writes: 0, reads: 0, options: [], ...initial };
  const query = fn => ({ setOptions: options => { state.options.push(options); return { exec: async () => { if (state.failure) throw Error('storage unavailable'); return fn(); } }; } });
  const model = { updateOne: (filter, update) => query(() => {
    state.writes++;
    if (state.eventRace && update.$setOnInsert) { state.rows.set(filter._id, { ...update.$setOnInsert, count: 1 }); state.eventRace = false; throw Object.assign(Error('race'), { code: 11000 }); }
    const prior = state.rows.get(filter._id);
    const row = prior || { ...update.$setOnInsert, count: 0 };
    Object.assign(row, update.$set); row.count += update.$inc.count; state.rows.set(filter._id, row);
    return { acknowledged: !state.unacknowledged, matchedCount: prior ? 1 : 0, upsertedCount: prior ? 0 : 1 };
  }) };
  const budget = { findOneAndUpdate: (filter, update) => query(() => {
    if (state.budgetRace && update.$setOnInsert) { state.budgets.set(filter._id, 1); state.budgetRace = false; throw Object.assign(Error('race'), { code: 11000 }); }
    const count = (state.budgets.get(filter._id) || 0) + 1;
    state.budgets.set(filter._id, count); return { count: state.forceBudget !== undefined && (!state.forceStage || filter._id.startsWith(`security-log:${state.forceStage}:`)) ? state.forceBudget : count };
  }) };
  const mocks = { '@/lib/mongodb': { connectDB: async () => { state.reads++; if (state.connectFailure) throw Error('offline'); if (state.hang) await new Promise(() => {}); } }, '@/lib/server-env': { getAuthSecret: () => 'isolated-test-secret-with-more-than-32-bytes' }, '@/models/SecurityEvent': { __esModule: true, default: model, SecurityEventBudget: budget } };
  return { state, mocks, writer: load('lib/security-events.ts', mocks) };
}

test('security event builder accepts only catalog fields and drops secrets, payloads, raw IP and untrusted descriptions', () => {
  const { securityEventData } = load('lib/security-event-data.ts');
  const value = securityEventData({ code: 'login_failure', operation: 'auth.login', password: 'SECRET_PASSWORD', email: 'PRIVATE_EMAIL', rawIp: '192.0.2.12', headers: 'AUTH_TOKEN', description: '<script>payload</script>', severity: 'high', result: 'success', resourceId: 'https://secret.example/private' }, new Date());
  for (const secret of ['SECRET_PASSWORD', 'PRIVATE_EMAIL', '192.0.2.12', 'AUTH_TOKEN', '<script>', 'secret.example']) assert.equal(JSON.stringify(value).includes(secret), false);
  assert.equal(value.severity, 'warning'); assert.equal(value.result, 'failure'); assert.equal(value.resourceId, undefined);
  for (const input of [{ code: 'arbitrary', operation: 'auth.login' }, { code: 'login_failure', operation: '/private?token=x' }, { code: 'login_success', operation: 'auth.login', actorId: 'forged' }, { code: 'login_failure', operation: 'auth.login', fingerprint: 'raw-address' }]) assert.throws(() => securityEventData(input, new Date()), /Invalid/);
});

test('security writer atomically aggregates repeated events and uses acknowledged results, HMAC IDs and bounded query options', async () => {
  const f = securityRepository();
  const input = { code: 'login_failure', operation: 'auth.login', fingerprint: f.writer.securityFingerprint('192.0.2.12') };
  assert.deepEqual(await f.writer.recordSecurityEvent(input), { stored: true });
  assert.deepEqual(await f.writer.recordSecurityEvent(input), { stored: true });
  assert.equal(f.state.rows.size, 1); const [row] = f.state.rows.values(); assert.equal(row.count, 2); assert.match(row._id, /^[a-f0-9]{64}$/);
  assert.equal(row.expiresAt - row.occurredAt, 90 * 86400000); assert.equal(JSON.stringify(row).includes('192.0.2.12'), false);
  assert.ok(f.state.options.every(options => options.maxTimeMS === 150 && options.signal instanceof AbortSignal));
  const unconfirmed = securityRepository({ unacknowledged: true }); assert.equal((await unconfirmed.writer.recordSecurityEvent(input)).stored, false);
});

test('security log caps restrict identity, global minute and daily writes without changing request authorization', async () => {
  const f = securityRepository(); const input = { code: 'login_failure', operation: 'auth.login' };
  for (let i = 0; i < 10; i++) assert.equal((await f.writer.recordSecurityEvent(input)).stored, true);
  assert.deepEqual(await f.writer.recordSecurityEvent(input), { stored: false, reason: 'limited' }); assert.equal([...f.state.rows.values()][0].count, 10);
  for (const [stage, count] of [['minute', 61], ['day', 1001]]) { const limited = securityRepository({ forceStage: stage, forceBudget: count }); assert.equal((await limited.writer.recordSecurityEvent(input)).reason, 'limited'); assert.equal(limited.state.writes, 0); if (stage === 'day') assert.equal(limited.state.budgets.size, 1); }
  assert.equal((await f.writer.recordSecurityEvent({ code: 'evil', operation: 'auth.login' })).reason, 'invalid');
});

test('security logger handles duplicate-key races, storage outages and bounded timeout without reporting confirmed storage', async () => {
  const input = { code: 'login_failure', operation: 'auth.login' };
  const raced = securityRepository({ budgetRace: true, eventRace: true }); assert.equal((await raced.writer.recordSecurityEvent(input)).stored, true); assert.equal([...raced.state.rows.values()][0].count, 2);
  for (const initial of [{ failure: true }, { connectFailure: true }, { hang: true }]) { const f = securityRepository(initial); assert.deepEqual(await f.writer.recordSecurityEvent(input), { stored: false, reason: 'unavailable' }); assert.equal(f.state.writes, 0); }
});

test('log storage failure does not grant member or anonymous administrator access', async () => {
  const f = securityRepository({ connectFailure: true });
  for (const session of [null, memberSession(testUserId)]) {
    const guard = load('lib/require-admin.ts', { '@/lib/require-user': { getVerifiedUser: async () => session }, '@/lib/security-events': f.writer, 'next/navigation': { redirect: url => { throw Error(`redirect:${url}`); } } });
    await assert.rejects(guard.requireAdmin(), /redirect:\/login/);
  }
  assert.equal(f.state.writes, 0);
});

test('security schemas declare TTL and list indexes without connecting or creating indexes', () => {
  const models = load('models/SecurityEvent.ts'); const indexes = models.default.schema.indexes();
  assert.ok(indexes.some(([fields, options]) => fields.expiresAt === 1 && options.expireAfterSeconds === 0));
  assert.ok(indexes.some(([fields]) => fields.occurredAt === -1 && fields._id === -1));
  assert.ok(models.SecurityEventBudget.schema.indexes().some(([fields, options]) => fields.expiresAt === 1 && options.expireAfterSeconds === 0));
  assert.equal(models.default.schema.path('description').options.maxlength, 200);
});

test('security monitoring rejects object/array operators, long searches, invalid enums and dates and escapes literal search', () => {
  const { securityQuery } = load('lib/security-monitor.ts', { '@/lib/require-admin': {} });
  for (const params of [{ q: { $ne: '' } }, { q: ['x'] }, { q: 'x'.repeat(81) }, { page: '1001' }, { severity: 'critical' }, { code: 'unknown' }, { result: 'unknown' }, { start: '2026-02-30' }, { start: '2026-01-01', end: '2026-11-01' }]) assert.throws(() => securityQuery(params), /Invalid/);
  const result = securityQuery({ q: 'a.*[x]', code: 'login_failure', severity: 'warning', result: 'failure', page: '2' });
  assert.equal(result.page, 2); assert.equal(result.filter.code, 'login_failure'); assert.ok(result.filter.$or[0].operation.test('a.*[x]')); assert.equal(result.filter.$or[0].operation.test('anything'), false);
});

test('all security monitoring reads guard current DB administrator privileges before querying, including revoked admins', async () => {
  for (const role of ['member', 'anonymous', 'revoked']) {
    let dbReads = 0;
    const service = load('lib/security-monitor.ts', { '@/lib/require-admin': { requireAdmin: async () => { throw Error(`denied:${role}`); } }, '@/lib/mongodb': { connectDB: async () => { dbReads++; } } });
    await assert.rejects(service.getSecurityEvents({}), /denied/); await assert.rejects(service.getSecurityStats(), /denied/); assert.equal(dbReads, 0);
  }
});

test('security monitoring reports database failure instead of fabricated empty success', async () => {
  const service = load('lib/security-monitor.ts', { '@/lib/require-admin': { requireAdmin: async () => adminSession }, '@/lib/mongodb': { connectDB: async () => { throw Error('offline'); } } });
  await assert.rejects(service.getSecurityEvents({}), /offline/); await assert.rejects(service.getSecurityStats(), /offline/);
});

test('administrator mutations log only completed operations with verified actor, without original content', async () => {
  const f = adminRepository(); const events = [];
  const service = load('lib/admin-management.ts', { ...f.mocks, '@/lib/security-events': { recordAdminMutation: async (...args) => { events.push(args); return { stored: false }; } } });
  await service.saveAdminNotice(undefined, 'PRIVATE TITLE', 'PRIVATE NOTICE BODY'); assert.deepEqual(events[0], ['notice.create', adminSession.user.id, undefined]);
  await service.deleteAdminNotice(testCommentId); assert.equal(events[1][0], 'notice.delete');
  f.state.allowed = false; await assert.rejects(service.saveAdminNotice(undefined, 'Blocked', 'Private'), /admin-denied/); assert.equal(events.length, 2);
  assert.equal(JSON.stringify(events).includes('PRIVATE'), false);
});

test('request limiting records blocked and unavailable checks while preserving fail-closed behavior', async () => {
  const events = []; let failure = false;
  const service = load('lib/request-rate-limit.ts', { '@/lib/server-env': testEnv, '@/lib/contacts': { consumeContactRateLimit: async () => { if (failure) throw Error('offline'); return false; } }, '@/lib/security-events': { recordSecurityEvent: async input => { events.push(input); return { stored: false }; } } });
  assert.equal(await service.consumePersonalOperation('profilePassword', `member:${testUserId}`, new Headers()), false);
  assert.equal(events.at(-1).code, 'rate_limited'); assert.equal(events.at(-1).operation, 'profile.password');
  failure = true; assert.equal(await service.consumePersonalOperation('profilePassword', `member:${testUserId}`, new Headers()), false); assert.equal(events.at(-1).code, 'rate_check_failed');
});

test('security event rendering escapes all displayed data and offers no modification forms', () => {
  const React = require('react'); const { renderToStaticMarkup } = require('react-dom/server');
  const { default: List } = load('components/SecurityEventList.tsx');
  const html = renderToStaticMarkup(React.createElement(List, { items: [{ id: 'safe', code: 'login_failure', severity: 'warning', result: 'failure', operation: '<script>evil</script>', description: '<img src=x onerror=evil()>', count: 2, occurredAt: new Date(0).toISOString(), lastOccurredAt: new Date(0).toISOString(), actorId: '<unsafe>', resourceType: 'contact', resourceId: '<private>' }] }));
  assert.equal(html.includes('<script>evil'), false); assert.ok(html.includes('&lt;script&gt;evil')); assert.equal(html.includes('<img src=x'), false); assert.equal(html.includes('<form'), false);
});

test('headers retain existing protections and observational CSP separates development from production', () => {
  const { securityHeaders } = load('lib/security-headers.ts'); const prod = Object.fromEntries(securityHeaders(false).map(row => [row.key, row.value]));
  assert.equal(prod['X-Content-Type-Options'], 'nosniff'); assert.equal(prod['X-Frame-Options'], 'DENY'); assert.ok(prod['Permissions-Policy']); assert.ok(prod['Referrer-Policy']);
  assert.equal(prod['Strict-Transport-Security'], undefined); assert.equal(prod['Content-Security-Policy'], undefined);
  const csp = prod['Content-Security-Policy-Report-Only']; for (const directive of ['default-src', 'script-src', 'style-src', 'img-src', 'connect-src', 'object-src', 'base-uri', 'frame-ancestors', 'form-action']) assert.ok(csp.includes(directive));
  assert.equal(csp.includes('unsafe-eval'), false); assert.ok(securityHeaders(true).some(row => row.value.includes('unsafe-eval'))); assert.equal(csp.includes('report-uri'), false);
});

test('CSRF review confirms Auth.js POST verification and Next Action Origin/Host guard in installed runtime, without claiming HTTP tests', () => {
  const core = fs.readFileSync(path.resolve('node_modules/@auth/core/lib/index.js'), 'utf8');
  for (const kind of ['credentials', 'signin', 'signout', 'session']) assert.ok(core.includes(kind));
  assert.ok(core.includes('validateCSRF')); const internal = fs.readFileSync(path.resolve('node_modules/next-auth/lib/actions.js'), 'utf8'); assert.ok(internal.includes('skipCSRFCheck'));
  const action = fs.readFileSync(path.resolve('node_modules/next/dist/server/app-render/action-handler.js'), 'utf8'); assert.ok(action.includes('originDomain')); assert.ok(action.includes('host')); assert.ok(action.includes('Invalid Server Actions request'));
  const route = fs.readFileSync(path.resolve('app/api/auth/[...nextauth]/route.ts'), 'utf8'); assert.ok(route.includes('GET')); assert.ok(route.includes('POST'));
});

test('public project lookup rejects malformed runtime slugs before any DB query', async () => {
  let reads = 0; const service = load('lib/projects.ts', { '@/lib/require-admin': {}, '@/lib/mongodb': { connectDB: async () => { reads++; } } });
  for (const slug of [{ $ne: '' }, ['x'], 'x'.repeat(121), '<script>', '']) assert.equal(await service.getProject(slug), null);
  assert.equal(reads, 0);
});

test('successful and failed Credentials authentication record safe outcomes for both account models', async () => {
  const request = new Request('https://example.com/api/auth/callback/credentials');
  for (const role of ['admin', 'member', 'failure']) {
    const events = [];
    const account = { _id: testUserId, role: role === 'admin' ? 'admin' : 'user', name: 'Name', email: 'PRIVATE_EMAIL', passwordHash: 'PRIVATE_HASH', active: true };
    const { config } = authConfiguration({ events, ...(role === 'admin' ? { admin: account } : { member: account }), passwordMatches: role !== 'failure' });
    const result = await config.providers[0].authorize({ email: 'person@example.com', password: 'PRIVATE_PASSWORD' }, request);
    assert.equal(Boolean(result), role !== 'failure'); assert.equal(events[0].code, role === 'failure' ? 'login_failure' : 'login_success');
    if (role !== 'failure') assert.equal(events[0].actorId, role === 'admin' ? testUserId : `member:${testUserId}`);
    for (const secret of ['PRIVATE_EMAIL', 'PRIVATE_HASH', 'PRIVATE_PASSWORD', 'person@example.com']) assert.equal(JSON.stringify(events).includes(secret), false);
  }
});

test('inactive, deleted and version-invalid session logs distinguish verified DB outcomes without exposing profile information', async () => {
  for (const [state, code] of [[{ role: 'user', active: false }, 'account_inactive'], [null, 'account_unavailable'], [{ role: 'user', active: true, sessionVersion: 2 }, 'session_invalid']]) {
    const events = [];
    const service = load('lib/member-session.ts', { '@/lib/mongodb': { connectDB: async () => {} }, '@/models/User': { findOne: () => ({ select: projection => ({ lean: () => ({ exec: async () => projection.role ? state : null }) }) }) }, '@/lib/security-events': { securityFingerprint: value => require('node:crypto').createHash('sha256').update(value).digest('hex'), recordSecurityEvent: async input => { events.push(input); return { stored: false }; } } });
    assert.equal(await service.currentMemberSession(testUserId, 0), null); assert.equal(events[0].code, code); assert.equal(events[0].actorId, undefined); assert.match(events[0].fingerprint, /^[a-f0-9]{64}$/);
  }
});

test('revoked administrator JWT fails the real DB guard and cannot read security monitoring data', async () => {
  let exists = true, queries = 0; const events = [];
  const logging = { securityFingerprint: value => require('node:crypto').createHash('sha256').update(value).digest('hex'), recordSecurityEvent: async input => { events.push(input); return { stored: false }; } };
  const user = load('lib/require-user.ts', { '@/auth': { auth: async () => adminSession }, '@/lib/mongodb': { connectDB: async () => {} }, '@/models/AdminUser': { exists: async filter => { assert.deepEqual(filter, { _id: adminSession.user.id, role: 'admin' }); return exists; } }, '@/models/User': {}, '@/lib/security-events': logging });
  const guards = load('lib/require-admin.ts', { '@/lib/require-user': user, '@/lib/security-events': logging, 'next/navigation': { redirect: () => { throw Error('denied'); } } });
  assert.equal((await guards.requireAdmin()).user.id, adminSession.user.id); exists = false;
  const monitor = load('lib/security-monitor.ts', { '@/lib/require-admin': guards, '@/lib/mongodb': { connectDB: async () => { queries++; } } });
  await assert.rejects(monitor.getSecurityEvents({}), /denied/); await assert.rejects(monitor.getSecurityStats(), /denied/); assert.equal(queries, 0); assert.ok(events.some(event => event.code === 'admin_verification_denied'));
});

test('security monitoring returns bounded safe DTOs and real aggregated occurrence statistics', async () => {
  let skip, limit, filter, projection, guarded = 0;
  const date = new Date(); const record = { _id: 'a'.repeat(64), code: 'login_failure', category: 'authentication', severity: 'warning', result: 'failure', operation: 'auth.login', resourceType: 'auth', description: 'Fixed description', count: 3, occurredAt: date, lastOccurredAt: date, secret: 'NOT_SELECTED' };
  const chain = { select: value => { projection = value; return chain; }, sort: () => chain, skip: value => { skip = value; return chain; }, limit: value => { limit = value; return chain; }, lean: () => chain, exec: async () => [record] };
  const service = load('lib/security-monitor.ts', { '@/lib/require-admin': { requireAdmin: async () => { guarded++; return adminSession; } }, '@/lib/mongodb': { connectDB: async () => {} }, '@/models/SecurityEvent': { countDocuments: async value => { filter = value; return 20001; }, find: () => chain, aggregate: stages => { assert.ok(stages[0].$match.occurredAt.$gte instanceof Date); return { exec: async () => [{ _id: { code: 'login_failure', category: 'authentication', severity: 'warning', result: 'failure' }, count: 3 }, { _id: { code: 'admin_change', category: 'administration', severity: 'info', result: 'success' }, count: 2 }] }; } } });
  const page = await service.getSecurityEvents({ page: '1000', code: 'login_failure' }); assert.equal(page.pages, 1000); assert.equal(skip, 19980); assert.equal(limit, 20); assert.equal(filter.code, 'login_failure'); assert.equal(projection.secret, undefined); assert.equal(JSON.stringify(page.items).includes('NOT_SELECTED'), false);
  const stats = await service.getSecurityStats(); assert.equal(stats.day.total, 5); assert.equal(stats.day.loginFailures, 3); assert.equal(stats.day.adminActions, 2); assert.equal(stats.week.warning, 3); assert.equal(guarded, 2);
});

test('successful password changes record only verified account identity even when audit storage is unavailable', async () => {
  const f = profileRepository(), events = [];
  const service = load('lib/profile.ts', { ...f.mocks, '@/lib/security-events': { recordSecurityEvent: async input => { events.push(input); return { stored: false }; } } });
  await service.changeOwnPassword('correct-old-password', 'new-password-123', 'new-password-123'); assert.equal(events.length, 1); assert.equal(events[0].code, 'password_changed'); assert.equal(events[0].actorId, `member:${testUserId}`); assert.equal(f.state.writes.length, 1);
  for (const value of ['correct-old-password', 'new-password-123', 'old-hash', 'new-hash']) assert.equal(JSON.stringify(events).includes(value), false);
});

test('foreign contact requests retain 404-style denial and audit only minimal identifiers, never private contact content', async () => {
  const f = contactRepository([privateMemberContact({ title: 'PRIVATE TITLE', content: 'PRIVATE BODY', email: 'PRIVATE EMAIL' })], { session: memberSession(otherUserId) }), events = [];
  const service = load('lib/contacts.ts', { ...f.mocks, '@/lib/security-events': { recordSecurityEvent: async input => { events.push(input); return { stored: false }; } } });
  assert.equal(await service.getContactView(testCommentId), null); await assert.rejects(service.updateContactByAuthor(testCommentId, editableContactFields)); await assert.rejects(service.deleteContact(testCommentId));
  assert.equal(events.length, 3); assert.ok(events.every(event => event.code === 'resource_access_denied' && event.actorId === `member:${otherUserId}`));
  assert.equal(JSON.stringify(events).includes('PRIVATE'), false); assert.equal(f.state.mutations.length, 0);
});

test('restored technology view retains usage donut categories, percentages and complete technology labels', () => {
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const { default: TechnologyUsage } = load('components/TechnologyUsage.tsx');
  const markup = renderToStaticMarkup(React.createElement(TechnologyUsage, { technologies: [{ name: 'MongoDB', category: 'Database', status: '사용 경험', usedCount: 1, categoryTotal: 1, percentage: 100, projects: [{ id: 'actual', title: '실제 프로젝트', summary: '원문 설명' }] }] }));
  assert.ok(markup.includes('기술 사용 비중 도넛 차트'));
  assert.ok(markup.includes('Programming'));
  assert.ok(markup.includes('Languages'));
  assert.ok(markup.includes('MongoDB'));
  assert.ok(markup.includes('100%'));
});

test('restored growth view retains year selection and complete original selected-year content', () => {
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const { default: Timeline } = load('components/GrowthJourneyTimeline.tsx');
  const items = [{ key: 'a', date: '2023-03-01', title: '입학 기록', type: 'enrollment', description: '직접 작성한 설명 전체를 보존합니다.', technologies: ['첫 기술'], href: '/experiences/actual' }, { key: 'b', date: '2026-10-01', title: '최근 기록', type: 'project', description: '원문', technologies: [] }];
  const markup = renderToStaticMarkup(React.createElement(Timeline, { items }));
  assert.ok(markup.includes('이전 연도'));
  assert.ok(markup.includes('다음 연도'));
  assert.ok(markup.includes('2023'));
  assert.ok(markup.includes('2026'));
  assert.ok(markup.includes('직접 작성한 설명 전체를 보존합니다.'));
  assert.ok(markup.includes('href="/experiences/actual"'));
  assert.ok(markup.includes('id="growth-year-records"'));
  assert.ok(!markup.includes('id="growth-year-2026"'));
  assert.ok(!markup.includes('id="growth-year-2025"'));
  assert.ok(!markup.includes('최근 기록'));
});

test('growth year selection shows only that year and previous/next controls wrap without requiring mounted sections', () => {
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  let selected = 0;
  const { default: Timeline } = load('components/GrowthJourneyTimeline.tsx', { react: { ...React, useMemo: fn => fn(), useState: () => [selected, value => { selected = value; }] } });
  const items = [2023, 2026].map(year => ({ key: String(year), date: `${year}-03-01`, title: `Record ${year}`, type: 'project', description: `Original ${year}`, technologies: [] }));
  const render = () => Timeline({ items });
  const buttons = tree => {
    const result = [];
    function walk(node) { if (!node || typeof node !== 'object') return; if (node.type === 'button') result.push(node); React.Children.forEach(node.props?.children, walk); }
    walk(tree); return result;
  };
  let markup = renderToStaticMarkup(render());
  assert.ok(markup.includes('Original 2023')); assert.ok(!markup.includes('Original 2026'));
  buttons(render()).filter(button => button.props['aria-controls'])[1].props.onClick();
  assert.equal(selected, 1); markup = renderToStaticMarkup(render());
  assert.ok(markup.includes('Original 2026')); assert.ok(!markup.includes('Original 2023'));
  assert.equal((markup.match(/id="growth-year-records"/g) || []).length, 1);
  buttons(render()).find(button => button.props['aria-label'] === '다음 연도').props.onClick(); assert.equal(selected, 0);
  buttons(render()).find(button => button.props['aria-label'] === '이전 연도').props.onClick(); assert.equal(selected, 1);
  assert.ok(renderToStaticMarkup(Timeline({ items: [] })).includes('관리자 페이지'));
});

test('About skills use existing records, deduplicate aliases, and never invent example tools', () => {
  const { buildAboutSkills } = load('lib/about-presentation.ts');
  const projects = [{ id: 'actual', title: '등록 프로젝트', techStack: ['Next.js 16', 'Next.js', 'MongoDB'] }];
  const experiences = [{ id: 'lab', title: '실습 기록', technologies: ['Auth.js', 'Server Actions'] }];
  const original = JSON.stringify({ projects, experiences });
  const skills = buildAboutSkills(projects, experiences, ['Tools | VS Code | 학습 중']);
  assert.equal(skills.filter(skill => skill.name === 'Next.js').length, 1);
  assert.equal(skills.find(skill => skill.name === 'MongoDB').category, 'Backend / Database');
  assert.equal(skills.find(skill => skill.name === 'Auth.js').category, 'Authentication / Security');
  assert.equal(skills.find(skill => skill.name === 'Next.js Server Actions').references[0].href, '/experiences/lab');
  assert.equal(skills.find(skill => skill.name === 'VS Code').status, '학습 중');
  assert.ok(!skills.some(skill => skill.name === 'Docker'));
  const aliased = buildAboutSkills([{ id: 'alias', title: '별칭 프로젝트', techStack: ['custom-tool'] }], [], ['Tools | Custom Tool | 사용 경험 | custom-tool']);
  assert.equal(aliased.length, 1);
  assert.equal(aliased[0].name, 'Custom Tool');
  assert.equal(aliased[0].references[0].href, '/projects/alias');
  assert.equal(JSON.stringify({ projects, experiences }), original);
});

test('About representative links only select provided database records', () => {
  const { selectAboutProjects } = load('lib/about-presentation.ts');
  assert.deepEqual(selectAboutProjects([]), []);
  const projects = [{ id: 'custom', title: '사용자 프로젝트', featured: true }, { id: 'repotutor', title: 'DB의 수정된 제목', featured: false }];
  const selected = selectAboutProjects(projects);
  assert.equal(selected[0].title, 'DB의 수정된 제목');
  assert.deepEqual(selected.map(project => project.id), ['repotutor', 'custom']);
  assert.ok(!selected.some(project => project.id === 'security-guide'));
});

test('About timeline distinguishes original period from real registration date and sorts recent first', () => {
  const { presentAboutTimeline } = load('lib/about-presentation.ts');
  const items = [{ key: 'project:p', date: '2025-01-01', title: '기간만 있는 프로젝트' }, { key: 'experience:e', date: '2026-10-21', title: '등록일 기록' }, { key: 'anchor:a', date: '2026-11-20', title: '직접 등록한 기록' }];
  const original = JSON.stringify(items);
  const result = presentAboutTimeline(items, [{ id: 'p', period: '2025' }], [{ id: 'e', createdAt: '2026-10-21T12:00:00Z' }], [{ id: 'a', date: '2026-11-20' }]);
  assert.equal(result[0].key, 'anchor:a');
  assert.equal(result.find(item => item.key === 'project:p').displayDate, '2025');
  assert.equal(result.find(item => item.key === 'project:p').dateTime, undefined);
  assert.equal(result.find(item => item.key === 'experience:e').dateSource, '등록일');
  assert.equal(JSON.stringify(items), original);
});

test('About vertical timeline renders newest year first with working section anchors and an empty state', () => {
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const { default: Timeline } = load('components/AboutGrowthTimeline.tsx', { '@/lib/about-presentation': load('lib/about-presentation.ts') });
  const items = [
    { key: 'new', date: '2026-11-20', displayDate: '2026.11.20', dateSource: '', title: '최근 기록', type: 'lab', description: '실제 내용', technologies: [], href: '/experiences/actual' },
    { key: 'old', date: '2025-01-01', displayDate: '2025', dateSource: '개발 기간', title: '이전 기록', type: 'project', description: '실제 내용', technologies: [] },
  ];
  const markup = renderToStaticMarkup(React.createElement(Timeline, { items }));
  assert.ok(markup.indexOf('id="about-year-2026"') < markup.indexOf('id="about-year-2025"'));
  assert.ok(markup.includes('href="/experiences/actual"'));
  assert.ok(!markup.includes('2025.01.01'));
  assert.ok(!markup.includes('실제 내용'));
  assert.ok(markup.includes('href="/experiences"'));
  assert.ok(renderToStaticMarkup(React.createElement(Timeline, { items: [] })).includes('아직 등록된 성장 기록이 없습니다.'));
});

test('compact About skills exclude course concepts and learning-only entries, with three plain groups', () => {
  const { selectCoreAboutSkills } = load('lib/about-presentation.ts');
  const ref = [{ title: '사용 기록', href: '/projects/actual', kind: '프로젝트' }];
  const result = selectCoreAboutSkills([
    { name: 'Next.js', references: ref }, { name: 'MongoDB', references: ref }, { name: 'Auth.js', references: ref },
    { name: 'DFS', references: ref }, { name: 'mmap', references: ref }, { name: 'Docker', references: [] },
  ]);
  assert.deepEqual(result.map(group => group.category), ['Frontend', 'Backend & Database', 'Security & Development']);
  assert.deepEqual(result.flatMap(group => group.names), ['Next.js', 'MongoDB', 'Auth.js']);
});

test('compact About timeline limits public highlights without mutating complete records', () => {
  const { selectCompactAboutTimeline } = load('lib/about-presentation.ts');
  const items = Array.from({ length: 10 }, (_, index) => ({ key: `project:${index}`, type: 'project', title: `기록 ${index}`, date: `2026-11-${String(index + 1).padStart(2, '0')}` }));
  const original = JSON.stringify(items);
  const result = selectCompactAboutTimeline(items);
  assert.equal(result.length, 6);
  assert.equal(result[0].key, 'project:9');
  assert.equal(JSON.stringify(items), original);
  const withMilestone = selectCompactAboutTimeline([...items, { key: 'anchor:enrolled', type: 'enrollment', title: '입학', date: '2023-03-01' }]);
  assert.ok(withMilestone.some(item => item.key === 'anchor:enrolled'));
  assert.equal(withMilestone.length, 6);
});

test('former starter hero copy is updated for display without mutating saved content', () => {
  const { presentHero } = load('lib/hero-presentation.ts');
  const saved = { eyebrow: 'WEB SECURITY & BACKEND DEVELOPER', titleBefore: '웹 보안과 백엔드에', titleAccent: '관심 많은', titleAfter: '초보 개발자', description: '직접 작성한 소개' };
  const original = { ...saved };
  const display = presentHero(saved);
  assert.equal(display.titleBefore, '여러 프로젝트와 실습을 진행하며,');
  assert.equal(display.titleAfter, '배우는 중입니다.');
  assert.equal(display.description, saved.description);
  assert.deepEqual(saved, original);
  const custom = { ...saved, titleBefore: '직접 작성한 제목', titleAccent: '', titleAfter: '' };
  assert.deepEqual(presentHero(custom), custom);
});

test('project viewport metadata stays inside the original source bounds', () => {
  const { projectMediaViewports } = load('data/project-media.ts');
  const frame = projectMediaViewports['/images/projects/majormate.png'];
  assert.ok(frame.top >= 0 && frame.height > 0 && frame.width > 0);
  assert.ok(frame.top + frame.height <= frame.sourceHeight);
  assert.equal(frame.height, 773);
});

test('actual Next Image server rendering accepts the MajorMate viewport', () => {
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const { default: Thumbnail } = load('components/ProjectThumbnail.tsx', { '@/data/project-media': load('data/project-media.ts') });
  const markup = renderToStaticMarkup(React.createElement(Thumbnail, { title: 'MajorMate', category: '팀 프로젝트', imageSrc: '/images/projects/majormate.png' }));
  assert.ok(markup.includes('project-content-viewport'));
  assert.ok(markup.includes('/images/projects/majormate.png'));
  assert.ok(!markup.includes('data-nimg="fill"'));
});

test('project card preserves authored summary and omits verbose feature records', () => {
  const { projectCardTechnologies } = load('lib/project-card-presentation.ts');
  const stack = ['Next.js 16', 'React 19', 'TypeScript', 'Tailwind CSS', 'shadcn/ui', 'MongoDB', 'React'];
  const originalStack = [...stack];
  assert.deepEqual(projectCardTechnologies(stack), ['TypeScript', 'React', 'Next.js']);
  assert.deepEqual(projectCardTechnologies(['HTML', 'CSS', 'JavaScript']), ['JavaScript', 'HTML', 'CSS']);
  assert.deepEqual(projectCardTechnologies(['Python', 'C', 'Node.js', 'AI']), ['Python', 'C', 'Node.js']);
  assert.deepEqual(stack, originalStack);
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const { default: Description } = load('components/ProjectCardDescription.tsx');
  const features = ['관리자 CRUD', '관리자 CRUD', '결제 기능 추가 예정', '향후 배포 자동화'];
  const original = [...features];
  const markup = renderToStaticMarkup(React.createElement(Description, { summary: '직접 작성한 프로젝트 설명', features }));
  assert.ok(markup.includes('직접 작성한 프로젝트 설명'));
  assert.ok(!markup.includes('관리자 CRUD'));
  assert.ok(!markup.includes('결제 기능'));
  assert.ok(!markup.includes('배포 자동화'));
  assert.deepEqual(features, original);
  const empty = renderToStaticMarkup(React.createElement(Description, { summary: '원문', features: [] }));
  assert.ok(!empty.includes('기능 기록'));
});

test('experience list only renders outcome and date when present in its data', () => {
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const { default: Entry } = load('components/ExperienceCard.tsx', { '@/data/experience': { getExperienceCategoryShortLabel: () => '실습' } });
  const experience = { id: 'test', title: '기록 제목', category: 'general', summary: '직접 작성한 실습 내용', technologies: [], images: [] };
  const empty = renderToStaticMarkup(React.createElement(Entry, { experience }));
  assert.ok(!empty.includes('기록된 결과·배운 점'));
  assert.ok(!empty.includes('진행 중'));
  assert.ok(!empty.includes('날짜 미등록'));
  const recorded = renderToStaticMarkup(React.createElement(Entry, { experience: { ...experience, results: '등록된 결과', startDate: '2026-11-21' } }));
  assert.ok(recorded.includes('등록된 결과'));
  assert.ok(recorded.includes('2026.11.21'));
});

test('legacy empty data and optional fields remain compatible', () => {
  assert.deepEqual(parse({}), empty);
  assert.equal(parse({ securityChecks: [{ title: '인증' }] }).securityChecks[0].status, 'pending');
});
test('unverified security check cannot be marked verified without evidence', () => {
  for (const missing of ['method', 'result', 'evidence']) {
    const check = { title: '인증', status: 'verified', method: 'HTTP', result: '접근 차단', evidence: '응답 기록' };
    delete check[missing];
    assert.throws(() => parse({ securityChecks: [check] }));
  }
  assert.equal(parse({ securityChecks: [{ title: '인증', status: 'verified', method: 'HTTP', result: '차단', evidence: '실행 기록' }] }).securityChecks[0].status, 'verified');
});
test('invalid statuses, oversized lists, nested operators and files are rejected', () => {
  for (const input of [{ securityChecks: [{ title: '인증', status: 'passed' }] }, { developmentSteps: Array(31).fill({ title: '단계' }) }, { developmentSteps: [{ title: { $ne: null } }] }, { problemRecords: [{ title: 'a'.repeat(161) }] }]) assert.throws(() => parse(input));
  assert.throws(() => parseCaseStudy(new Blob(['{}'])));
  assert.throws(() => parseCaseStudy('bad-json'));
  assert.throws(() => parseCaseStudy(' '.repeat(250001)));
});
test('dangerous links are blocked; HTTP and local images are allowed', () => {
  for (const value of ['javascript:alert(1)', 'data:text/html,hi', '//evil.test', '/\\evil.test', 'https://user:pass@example.com', 'https://example.com\n']) assert.equal(isSafeUrl(value, true), false, value);
  assert.equal(isSafeUrl('/images/projects/a.png', true), true);
  assert.equal(isSafeUrl('https://example.com/path?q=hello'), true);
  assert.throws(() => parse({ developmentSteps: [{ title: '단계', link: 'javascript:alert(1)' }] }));
});
test('field allowlist discards update operators and preserves explicit ordering', () => {
  const value = parse({ developmentSteps: [{ title: '두 번째', $set: { featured: true } }, { title: '첫 번째' }] });
  assert.deepEqual(value.developmentSteps.map(row => row.title), ['두 번째', '첫 번째']);
  assert.equal(Object.hasOwn(value.developmentSteps[0], '$set'), false);
});
test('login limiter hashes identities, checks both buckets, and fails closed', async () => {
  const previous = process.env.AUTH_SECRET;
  process.env.AUTH_SECRET = 'test-only-secret-that-is-long-enough-for-tests';
  try {
    const calls = [];
    const limiter = load('lib/login-rate-limit.ts', { '@/lib/contacts': { consumeContactRateLimit: async (key, maximum) => { calls.push({ key, maximum }); return maximum !== 10; } } });
    assert.equal(await limiter.consumeLoginAttempt('user@example.com', new Request('http://localhost')), false);
    assert.deepEqual(calls.map(call => call.maximum), [10, 40]);
    assert.ok(calls.every(call => !call.key.includes('user@example.com')));
    const broken = load('lib/login-rate-limit.ts', { '@/lib/contacts': { consumeContactRateLimit: async () => { throw Error('offline'); } } });
    assert.equal(await broken.consumeLoginAttempt('user@example.com', new Request('http://localhost')), false);
    delete process.env.AUTH_SECRET;
    assert.equal(await limiter.consumeLoginAttempt('user@example.com', new Request('http://localhost')), false);
  } finally { if (previous === undefined) delete process.env.AUTH_SECRET; else process.env.AUTH_SECRET = previous; }
});
test('authorization limits credentials before account lookup and bcrypt', async () => {
  let config;
  let lookups = 0;
  load('auth.ts', {
    'next-auth': options => { config = typeof options === 'function' ? options() : options; return {}; },
    '@/lib/server-env': { getAuthSecret: () => 'test-only-secret-that-is-long-enough-for-tests' },
    'next-auth/providers/credentials': options => options,
    '@/lib/admin-users': { getAdminByEmail: async () => { lookups++; return null; } },
    '@/lib/users': { getMemberByEmail: async () => { lookups++; return null; } },
    '@/lib/login-rate-limit': { consumeLoginAttempt: async () => false },
    bcryptjs: { compare: async () => { throw Error('must not hash'); } },
  });
  assert.equal(await config.providers[0].authorize({ email: 'user@example.com', password: 'secret' }, new Request('http://localhost')), null);
  assert.equal(lookups, 0);
});
test('growth timeline includes actual records and deduplicates linked entries', () => {
  const { buildGrowthJourney } = load('lib/growth.ts', { '@/lib/require-admin': {}, '@/lib/mongodb': {}, '@/models/GrowthEvent': {} });
  const projects = [{ id: 'one', title: '실제 프로젝트', summary: '설명', learned: ['배운 점'], techStack: ['TypeScript'], period: '2026.10' }];
  const events = [{ id: 'event', date: '2026-10-01', title: '학습 기록', description: '회고', type: 'project', visible: true, technologies: [], linkedProjectId: 'one', growthValue: 0 }];
  assert.equal(buildGrowthJourney(projects, [], [], '2026-11-21').timeline.length, 1);
  const result = buildGrowthJourney(projects, [], events, '2026-11-21').timeline;
  assert.equal(result.length, 1);
  assert.equal(result[0].href, '/projects/one');
  assert.deepEqual(result[0].technologies, ['TypeScript']);
});

const testUserId = 'a'.repeat(24);
const otherUserId = 'b'.repeat(24);
const testCommentId = 'c'.repeat(24);
const testVisitorId = '12345678-1234-4234-8234-123456789abc';
const testSecret = 'isolated-test-secret-with-at-least-32-characters';
const testEnv = { getAuthSecret: () => testSecret, getServerSecret: () => testSecret };

function commentRepository(authorId) {
  const record = { _id: testCommentId, projectSlug: 'portfolio', authorId, content: 'before' };
  let writes = 0;
  const matches = filter => record._id === filter._id && record.projectSlug === filter.projectSlug && filter.authorId.$in.includes(record.authorId);
  const model = {
    create: async input => { writes++; Object.assign(record, input); },
    findOneAndUpdate: (filter, update) => ({ exec: async () => { if (!matches(filter)) return null; writes++; Object.assign(record, update); return record; } }),
    findOneAndDelete: filter => ({ exec: async () => { if (!matches(filter)) return null; writes++; return record; } }),
    exists: async () => true,
    find: () => ({ sort: () => ({ exec: async () => [{ ...record, _id: { toString: () => testCommentId }, authorName: 'existing', createdAt: new Date(0), updatedAt: new Date(0) }] }) }),
  };
  const repository = load('lib/project-interactions.ts', {
    '@/lib/mongodb': { connectDB: async () => {} },
    '@/models/ProjectComment': model, '@/models/ProjectLike': {},
  });
  return { repository, record, writes: () => writes };
}

test('comment ownership accepts canonical and exact legacy account IDs without migrating data', async () => {
  for (const owner of [`user:${testUserId}`, testUserId]) {
    const { repository, record, writes } = commentRepository(owner);
    await repository.updateProjectComment({ projectSlug: 'portfolio', commentId: testCommentId, authorId: testUserId, content: 'after' });
    assert.equal(record.content, 'after');
    assert.equal(record.authorId, owner);
    await repository.deleteProjectComment({ projectSlug: 'portfolio', commentId: testCommentId, authorId: testUserId });
    assert.equal(writes(), 2);
  }
});

test('foreign, anonymous, missing-owner and different-project comments cannot be claimed', async () => {
  for (const owner of [`user:${otherUserId}`, otherUserId, `visitor:${testVisitorId}`, undefined, '']) {
    const { repository, writes } = commentRepository(owner);
    const input = { projectSlug: 'portfolio', commentId: testCommentId, authorId: testUserId, content: 'attack' };
    await assert.rejects(repository.updateProjectComment(input), repository.ProjectCommentForbiddenError);
    await assert.rejects(repository.deleteProjectComment(input), repository.ProjectCommentForbiddenError);
    assert.equal(writes(), 0);
  }
  const { repository, writes } = commentRepository(`user:${testUserId}`);
  await assert.rejects(repository.updateProjectComment({ projectSlug: 'another-project', commentId: testCommentId, authorId: testUserId, content: 'attack' }));
  assert.equal(writes(), 0);
});

test('existing comments remain readable; invalid IDs and operator content are rejected', async () => {
  const { repository } = commentRepository(undefined);
  const comments = await repository.getProjectComments('portfolio');
  assert.equal(comments[0].content, 'before');
  assert.equal(comments[0].authorId, undefined);
  for (const commentId of [{ $ne: null }, 'invalid']) await assert.rejects(repository.deleteProjectComment({ commentId, projectSlug: 'portfolio', authorId: testUserId }));
  await assert.rejects(repository.updateProjectComment({ commentId: testCommentId, projectSlug: 'portfolio', authorId: testUserId, content: { $set: 'bad' } }));
});

test('signed visitor tokens detect tampering, expiration, invalid type and extra fields', () => {
  const visitor = load('lib/visitor-identity.ts', { '@/lib/server-env': testEnv, 'next/headers': {} });
  const now = 1_800_000_000_000;
  const token = visitor.encodeVisitor(testVisitorId, now);
  assert.deepEqual(visitor.decodeVisitor(token, now), { id: testVisitorId, legacy: false });
  assert.equal(visitor.decodeVisitor(testVisitorId, now), null);
  for (const value of [null, {}, [], 123, '', 'a'.repeat(5000), token + '.extra', token.replace(testVisitorId, '22345678-1234-4234-8234-123456789abc'), token.slice(0, -1) + (token.endsWith('0') ? '1' : '0')]) assert.equal(visitor.decodeVisitor(value, now), null);
  assert.equal(visitor.decodeVisitor(token, now + visitor.visitorLifetime * 1000), null);
});

test('visitor cookies rotate unsigned and invalid identifiers without adopting submitted UUIDs', async () => {
  for (const previous of [testVisitorId, 'tampered']) {
    let saved;
    const visitor = load('lib/visitor-identity.ts', {
      '@/lib/server-env': testEnv,
      'next/headers': { cookies: async () => ({ get: () => ({ value: previous }), set: (...args) => { saved = args; } }) },
    });
    const id = await visitor.getVisitorId();
    assert.notEqual(id, previous);
    assert.equal(visitor.decodeVisitor(saved[1]).id, id);
    assert.equal(saved[2].httpOnly, true);
    assert.equal(saved[2].sameSite, 'lax');
    assert.equal(saved[2].secure, process.env.NODE_ENV === 'production');
    assert.equal(saved[2].path, '/');
    assert.equal(saved[2].maxAge, visitor.visitorLifetime);
  }
});

test('admin access checks current database role and denies revoked or invalid sessions', async () => {
  for (const exists of [true, false]) {
    let checked;
    const admin = load('lib/require-admin.ts', {
      '@/auth': { auth: async () => ({ user: { id: testUserId, role: 'admin' } }) },
      '@/lib/mongodb': { connectDB: async () => {} },
      '@/models/AdminUser': { exists: async query => { checked = query; return exists; } },
      'next/navigation': { redirect: () => { throw Error('redirect'); } },
    });
    assert.equal(Boolean(await admin.getVerifiedAdmin()), exists);
    assert.deepEqual(checked, { _id: testUserId, role: 'admin' });
    if (exists) await admin.requireAdmin();
    else await assert.rejects(admin.requireAdmin(), /redirect/);
  }
  const admin = load('lib/require-admin.ts', {
    '@/auth': { auth: async () => ({ user: { id: { $ne: null }, role: 'admin' } }) },
    '@/lib/mongodb': { connectDB: async () => { throw Error('must not connect'); } }, '@/models/AdminUser': {},
  });
  assert.equal(await admin.getVerifiedAdmin(), null);
});

test('interaction limits enforce both actor and shared address buckets and fail closed', async () => {
  const calls = [];
  const limits = load('lib/request-rate-limit.ts', {
    '@/lib/server-env': testEnv,
    '@/lib/contacts': { consumeContactRateLimit: async (key, maximum) => { calls.push({ key, maximum }); return !key.includes(':address:'); } },
  });
  for (const operation of ['like', 'commentCreate', 'commentUpdate', 'commentDelete']) {
    assert.equal(await limits.consumeInteractionLimit(operation, `visitor:${testVisitorId}`, new Headers()), false);
  }
  assert.deepEqual(calls.map(call => call.maximum), [60, 120, 10, 30, 30, 60, 30, 60]);
  assert.ok(calls.every(call => !call.key.includes(testVisitorId)));
  const oldAddress = calls[1].key;
  await limits.consumeInteractionLimit('like', 'visitor:new-cookie', new Headers());
  assert.equal(calls.at(-1).key, oldAddress);
  const broken = load('lib/request-rate-limit.ts', { '@/lib/server-env': testEnv, '@/lib/contacts': { consumeContactRateLimit: async () => { throw Error('offline'); } } });
  assert.equal(await broken.consumeInteractionLimit('like', testUserId, new Headers()), false);
});

test('IP fingerprint ignores untrusted forwarding headers and rejects malformed addresses', () => {
  const previous = { VERCEL: process.env.VERCEL, TRUST_PROXY_HEADERS: process.env.TRUST_PROXY_HEADERS };
  const limits = load('lib/request-rate-limit.ts', { '@/lib/server-env': testEnv, '@/lib/contacts': {} });
  try {
    delete process.env.VERCEL; delete process.env.TRUST_PROXY_HEADERS;
    const headers = new Headers({ 'x-forwarded-for': '203.0.113.1', 'x-vercel-forwarded-for': '203.0.113.2' });
    assert.equal(limits.getClientAddress(headers), 'unknown');
    process.env.TRUST_PROXY_HEADERS = 'true';
    assert.equal(limits.getClientAddress(headers), '203.0.113.1');
    process.env.VERCEL = '1';
    assert.equal(limits.getClientAddress(headers), '203.0.113.2');
    assert.equal(limits.getClientAddress(new Headers({ 'x-vercel-forwarded-for': 'forged' })), 'unknown');
  } finally {
    for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  }
});

test('Mongo limiter uses atomic increments, duplicate-upsert retry and window keys independent of TTL deletion', async () => {
  const calls = [];
  let count = 0;
  let duplicate = true;
  const contacts = load('lib/contacts.ts', {
    '@/lib/mongodb': { connectDB: async () => {} }, '@/models/Contact': {},
    '@/models/ContactRateLimit': { init: async () => {}, findOneAndUpdate: (filter, update, options) => ({ exec: async () => {
      calls.push({ filter, update, options });
      if (duplicate) { duplicate = false; throw { code: 11000 }; }
      return { count: ++count };
    } }) },
  });
  const originalNow = Date.now;
  try {
    Date.now = () => 1_800_000;
    assert.equal(await contacts.consumeContactRateLimit('test', 2), true);
    assert.equal(await contacts.consumeContactRateLimit('test', 2), true);
    assert.equal(await contacts.consumeContactRateLimit('test', 2), false);
    assert.ok(calls.every(call => call.update.$inc.count === 1));
    assert.equal(calls[1].options.upsert, undefined);
    assert.equal(calls[0].update.$setOnInsert.expiresAt.getTime(), 3_600_000);
    Date.now = () => 2_700_000;
    await contacts.consumeContactRateLimit('test', 2);
    assert.notEqual(calls.at(-1).filter.key, calls[0].filter.key);
    assert.equal(await contacts.consumeContactRateLimit({ $ne: null }), false);
  } finally { Date.now = originalNow; }
});

test('server environment validation fails safely without exposing secret values', () => {
  const keys = ['AUTH_SECRET', 'MONGODB_URI', 'CONTACT_ACCESS_SECRET'];
  const previous = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  const env = load('lib/server-env.ts');
  try {
    delete process.env.AUTH_SECRET; delete process.env.MONGODB_URI; delete process.env.CONTACT_ACCESS_SECRET;
    assert.throws(() => env.getAuthSecret(), /AUTH_SECRET/);
    assert.throws(() => env.getMongoUri(), /MONGODB_URI/);
    process.env.AUTH_SECRET = 'replace-with-a-long-random-secret';
    assert.throws(() => env.getAuthSecret());
    process.env.AUTH_SECRET = testSecret;
    assert.equal(env.getServerSecret('CONTACT_ACCESS_SECRET'), testSecret);
    process.env.CONTACT_ACCESS_SECRET = 'short';
    assert.throws(() => env.getServerSecret('CONTACT_ACCESS_SECRET'));
    process.env.MONGODB_URI = 'https://private-value';
    assert.throws(() => env.getMongoUri(), error => !error.message.includes('private-value'));
    process.env.MONGODB_URI = 'mongodb://localhost/isolated';
    assert.equal(env.getMongoUri(), 'mongodb://localhost/isolated');
  } finally { for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } }
});

test('input helpers reject operator values and escape literal search expressions', () => {
  const input = load('lib/input-validation.ts');
  assert.equal(input.isObjectId({ $ne: null }), false);
  assert.equal(input.isObjectId(testUserId), true);
  assert.equal(input.isProjectSlug({ $regex: '.*' }), false);
  assert.equal(input.isProjectSlug('../admin'), false);
  assert.equal(input.isProjectSlug('portfolio-semester1'), true);
  const value = '.*+$?^{}()|[]\\';
  assert.equal(new RegExp(input.escapeRegExp(value)).test(value), true);
  const data = new FormData(); data.set('name', new Blob(['bad']), 'bad.txt');
  assert.equal(input.getFormText(data, 'name'), '');
});

test('profile uploads decode actual images, check MIME and size, and respect Base64 storage bounds', async () => {
  const sharp = require('sharp');
  const image = load('lib/profile-image.ts');
  for (const format of ['jpeg', 'png', 'webp']) {
    const bytes = await sharp({ create: { width: 2, height: 2, channels: 3, background: '#123456' } }).toFormat(format).toBuffer();
    const type = `image/${format}`;
    const result = await image.encodeProfileImage(new File([bytes], 'photo', { type }));
    assert.ok(result.startsWith(`data:${type};base64,`));
    assert.ok(result.length < image.maxProfileDataUrlLength);
    await assert.rejects(image.encodeProfileImage(new File([bytes], 'fake', { type: format === 'png' ? 'image/jpeg' : 'image/png' })));
  }
  for (const file of [new File([], 'empty', { type: 'image/png' }), new File(['<svg/>'], 'x.svg', { type: 'image/svg+xml' }), new File(['<script>bad</script>'], 'fake.png', { type: 'image/png' }), new File([new Uint8Array(image.maxProfileImageBytes + 1)], 'large.png', { type: 'image/png' })]) await assert.rejects(image.encodeProfileImage(file));
  const bomb = await sharp({ create: { width: 5000, height: 5000, channels: 3, background: '#ffffff' } }).png().toBuffer();
  await assert.rejects(image.encodeProfileImage(new File([bomb], 'bomb.png', { type: 'image/png' })));
  assert.ok(Math.ceil(image.maxProfileImageBytes / 3) * 4 + 30 < image.maxProfileDataUrlLength);
});

function interactionActions({ allowed = true, signedIn = true, member = false } = {}) {
  const writes = [];
  const checks = [];
  let projectQueries = 0;
  const actions = load('actions/project-interactions.ts', {
    '@/lib/require-user': { getVerifiedUser: async () => signedIn ? { user: { id: member ? `member:${testUserId}` : testUserId, role: member ? 'user' : 'admin', accountType: member ? 'member' : 'admin' } } : null },
    '@/auth': { auth: async () => signedIn ? { user: { id: testUserId, role: 'admin' } } : null },
    '@/lib/require-admin': { getVerifiedAdmin: async () => ({ user: { id: testUserId, role: 'admin' } }) },
    '@/lib/visitor-identity': { getVisitorId: async () => testVisitorId },
    '@/lib/request-rate-limit': { consumeInteractionLimit: async (...args) => { checks.push(args); return allowed; } },
    '@/lib/projects': { getProject: async () => { projectQueries++; return { bookmarkId: testUserId }; } },
    '@/lib/content-interactions': {
      setContentLike: async (type, id, operation) => { const actor = signedIn ? `user:${member ? 'member:' : ''}${testUserId}` : `visitor:${testVisitorId}`; checks.push(['like', actor]); if (!allowed) throw Error('limited'); writes.push(['like', [id, actor, operation]]); return { liked: true, count: 1 }; },
      createContentComment: async (type, id, content, name) => { if (typeof content !== 'string' || !content.trim() || content.length > 1000) throw Error('invalid'); const actor = signedIn ? `user:${member ? 'member:' : ''}${testUserId}` : `visitor:${testVisitorId}`; checks.push(['commentCreate', actor]); if (!allowed) throw Error('limited'); writes.push(['create', { id, authorId: actor, content, authorName: name }]); },
      changeOwnComment: async (type, id, commentId, operation, content) => { if (!signedIn) throw Error('denied'); const actor = member ? `member:${testUserId}` : testUserId; checks.push([operation === 'update' ? 'commentUpdate' : 'commentDelete', `user:${actor}`]); if (!allowed) throw Error('limited'); writes.push([operation, { id, commentId, authorId: actor, content }]); },
    },
    '@/lib/project-interactions': {
      createProjectComment: async value => writes.push(['create', value]),
      updateProjectComment: async value => writes.push(['update', value]),
      deleteProjectComment: async value => writes.push(['delete', value]),
      toggleProjectLike: async (...value) => { writes.push(['like', value]); return { liked: true, count: 1 }; },
      ProjectCommentForbiddenError: class extends Error {}, ProjectCommentNotFoundError: class extends Error {},
    },
    'next/headers': { headers: async () => new Headers() },
    'next/cache': { revalidatePath: () => {} },
  });
  const form = new FormData();
  for (const [key, value] of Object.entries({ projectSlug: 'portfolio', commentId: testCommentId, content: '<script>literal text</script>', authorName: 'visitor', authorId: otherUserId, userId: otherUserId, role: 'admin' })) form.set(key, value);
  return { actions, writes, checks, form, projectQueries: () => projectQueries };
}

test('comment actions derive ownership from session, preserve text and ignore submitted identities', async () => {
  const { actions, writes, form } = interactionActions();
  assert.equal((await actions.createProjectCommentAction({}, form)).status, 'success');
  assert.equal(writes[0][1].authorId, `user:${testUserId}`);
  assert.equal(writes[0][1].content, '<script>literal text</script>');
  assert.equal((await actions.updateProjectCommentAction({}, form)).status, 'success');
  assert.equal(writes[1][1].authorId, testUserId);
  assert.equal(writes[1][1].id, testUserId);
  assert.equal((await actions.deleteProjectCommentAction({}, form)).status, 'success');
  const guest = interactionActions({ signedIn: false });
  assert.equal((await guest.actions.createProjectCommentAction({}, guest.form)).status, 'success');
  assert.equal(guest.writes[0][1].authorId, `visitor:${testVisitorId}`);
  assert.equal((await guest.actions.deleteProjectCommentAction({}, guest.form)).status, 'error');
  assert.equal(guest.writes.length, 1);
});

test('all interaction actions stop before writes when rate-limited; malformed slugs never reach DB', async () => {
  const { actions, writes, checks, form, projectQueries } = interactionActions({ allowed: false });
  assert.equal((await actions.likeProjectAction('portfolio')).ok, false);
  for (const action of [actions.createProjectCommentAction, actions.updateProjectCommentAction, actions.deleteProjectCommentAction]) assert.equal((await action({}, form)).status, 'error');
  assert.deepEqual(checks.map(row => row[0]), ['like', 'commentCreate', 'commentUpdate', 'commentDelete']);
  assert.equal(writes.length, 0);
  const previous = projectQueries();
  assert.equal((await actions.likeProjectAction({ $ne: null })).ok, false);
  assert.equal(projectQueries(), previous);
  form.set('content', new Blob(['bad']), 'bad.txt');
  assert.equal((await actions.createProjectCommentAction({}, form)).status, 'error');
});

test('contact management and answer actions recheck admin privileges before any mutation', async () => {
  let checked = 0;
  const actions = load('actions/contacts.ts', {
    '@/auth': { auth: async () => ({ user: { id: testUserId, role: 'admin' } }) },
    '@/lib/require-admin': { requireAdmin: async () => { checked++; throw Error('revoked'); } },
    '@/lib/request-rate-limit': {}, '@/lib/contact-access': { hasContactAccess: async () => false },
    '@/lib/contacts': new Proxy({}, { get: () => () => { throw Error('must not mutate'); } }),
    'next/navigation': { redirect: () => { throw Error('redirect'); } },
  });
  const form = new FormData(); form.set('id', testCommentId);
  for (const action of [actions.updateOwnContactAction, actions.deleteOwnContactAction, actions.saveContactAnswerAction, actions.deleteContactAnswerAction, actions.deleteContactAction]) await assert.rejects(action(form), /revoked/);
  assert.equal(checked, 5);
});

test('rate-limit schema retains unique bucket and TTL expiry indexes without connecting to MongoDB', () => {
  const model = load('models/ContactRateLimit.ts').default;
  const indexes = model.schema.indexes();
  assert.ok(indexes.some(([fields, options]) => fields.key === 1 && options.unique === true));
  assert.ok(indexes.some(([fields, options]) => fields.expiresAt === 1 && options.expireAfterSeconds === 0));
});

test('simultaneous limiter calls accept only the configured count using returned atomic increments', async () => {
  let count = 0;
  const contacts = load('lib/contacts.ts', {
    '@/lib/mongodb': { connectDB: async () => {} }, '@/models/Contact': {},
    '@/models/ContactRateLimit': { init: async () => {}, findOneAndUpdate: () => ({ exec: async () => ({ count: ++count }) }) },
  });
  const results = await Promise.all(Array.from({ length: 20 }, () => contacts.consumeContactRateLimit('same-bucket', 5)));
  assert.equal(results.filter(Boolean).length, 5);
  assert.equal(count, 20);
});

test('signed visitor cookie is reused without granting account ownership', async () => {
  let value;
  const visitor = load('lib/visitor-identity.ts', {
    '@/lib/server-env': testEnv,
    'next/headers': { cookies: async () => ({ get: () => ({ value }), set: () => { throw Error('must not replace valid cookie'); } }) },
  });
  value = visitor.encodeVisitor(testVisitorId);
  assert.equal(await visitor.getVisitorId(), testVisitorId);
  const { repository } = commentRepository(`visitor:${testVisitorId}`);
  await assert.rejects(repository.deleteProjectComment({ projectSlug: 'portfolio', commentId: testCommentId, authorId: `visitor:${testVisitorId}` }), repository.ProjectCommentForbiddenError);
});

test('profile upload policy leaves multipart overhead and bounds stored Base64 separately', () => {
  const config = load('next.config.ts').default;
  const image = load('lib/profile-image.ts');
  assert.equal(config.experimental.serverActions.bodySizeLimit, '2mb');
  assert.ok(2 * 1024 * 1024 - image.maxProfileImageBytes > 20000);
  assert.ok(Math.ceil(image.maxProfileImageBytes / 3) * 4 + 30 <= image.maxProfileDataUrlLength);
});

function authConfiguration({ admin = null, member = null, allowed = true, passwordMatches = true, sessionProfile = {}, events = [] } = {}) {
  let config;
  const calls = [];
  load('auth.ts', {
    'next-auth': options => { config = options(); return {}; },
    'next-auth/providers/credentials': options => options,
    '@/lib/server-env': testEnv,
    '@/lib/member-session': { currentMemberSession: async () => sessionProfile },
    '@/lib/security-events': { recordSecurityEvent: async input => { events.push(input); return { stored: false }; } },
    '@/lib/login-rate-limit': { consumeLoginAttempt: async email => { calls.push(['limit', email]); return allowed; } },
    '@/lib/admin-users': { getAdminByEmail: async email => { calls.push(['admin', email]); return admin; } },
    '@/lib/users': { getMemberByEmail: async email => { calls.push(['member', email]); return member; } },
    bcryptjs: { compare: async () => { calls.push(['bcrypt']); return passwordMatches; } },
  });
  return { config, calls };
}

test('member model reserves user role, normalizes email and hides password hashes', async () => {
  const model = load('models/User.ts').default;
  assert.equal(model.schema.path('passwordHash').options.select, false);
  assert.deepEqual(model.schema.path('role').options.enum, ['user']);
  assert.equal(model.schema.path('role').options.immutable, true);
  assert.ok(model.schema.indexes().some(([fields, options]) => fields.email === 1 && options.unique));
  const member = new model({ name: 'Member', email: ' MEMBER@EXAMPLE.COM ', passwordHash: 'hashed' });
  assert.equal(member.email, 'member@example.com');
  assert.equal(member.role, 'user');
  assert.equal(member.active, true);
  await assert.rejects(new model({ name: 'Member', email: 'x@example.com', passwordHash: 'hash', role: 'admin' }).validate());
});

test('signup validation rejects malformed input and enforces bcrypt byte bounds', () => {
  const validation = load('lib/auth-validation.ts');
  assert.equal(validation.normalizeEmail(' MEMBER@Example.COM '), 'member@example.com');
  for (const value of [{ $ne: null }, null, 123]) assert.equal(validation.normalizeEmail(value), '');
  for (const email of ['', 'bad', 'a@b', 'a b@example.com', 'a'.repeat(250) + '@example.com']) assert.equal(validation.isEmail(email), false);
  for (const name of ['', 'a', '<script>', 'a\nb', 'a'.repeat(31)]) assert.equal(validation.isNickname(name), false);
  assert.equal(validation.isNickname('회원 이름_1'), true);
  assert.equal(validation.isSignupPassword('x'.repeat(8)), false);
  assert.equal(validation.isSignupPassword('x'.repeat(9)), true);
  assert.equal(validation.isSignupPassword('x'.repeat(12)), true);
  assert.equal(validation.isSignupPassword('x'.repeat(72)), true);
  assert.equal(validation.isSignupPassword('x'.repeat(73)), false);
  assert.equal(validation.isSignupPassword('가'.repeat(25)), false);
});

function signupRepository({ adminExists = false, memberExists = false, concurrent = false, realHash = false } = {}) {
  const records = [];
  let hashes = 0;
  let indexed = false;
  const users = load('lib/users.ts', {
    '@/lib/mongodb': { connectDB: async () => {} },
    '@/models/AdminUser': { exists: async () => adminExists },
    '@/models/User': {
      init: async () => { indexed = true; }, exists: async () => memberExists,
      create: async value => { assert.equal(indexed, true); if (concurrent && records.length) throw { code: 11000 }; records.push(value); },
    },
    bcryptjs: { hash: async (password, cost) => { hashes++; assert.equal(cost, 12); return realHash ? require('bcryptjs').hash(password, cost) : 'test-hash'; } },
  });
  return { users, records, hashes: () => hashes };
}

test('signup stores a real bcrypt hash and ignores elevated role or submitted IDs', async () => {
  const { users, records } = signupRepository({ realHash: true });
  const password = 'member-password-123';
  await users.registerMember({ name: 'Member', email: ' MEMBER@Example.com ', password, role: 'admin', userId: otherUserId, active: false });
  assert.equal(records.length, 1);
  assert.deepEqual(Object.keys(records[0]).sort(), ['active', 'email', 'name', 'passwordHash', 'role']);
  assert.equal(records[0].role, 'user');
  assert.equal(records[0].active, true);
  assert.equal(records[0].email, 'member@example.com');
  assert.notEqual(records[0].passwordHash, password);
  assert.equal(await require('bcryptjs').compare(password, records[0].passwordHash), true);
});

test('existing admin/member emails reject signup before hashing; concurrent duplicates are handled', async () => {
  for (const options of [{ adminExists: true }, { memberExists: true }]) {
    const { users, hashes } = signupRepository(options);
    await assert.rejects(users.registerMember({ name: 'Member', email: 'same@example.com', password: 'member-password-123' }), users.EmailUnavailableError);
    assert.equal(hashes(), 0);
  }
  const { users, records } = signupRepository({ concurrent: true });
  const input = { name: 'Member', email: 'same@example.com', password: 'member-password-123' };
  const results = await Promise.allSettled([users.registerMember(input), users.registerMember(input)]);
  assert.equal(records.length, 1);
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  assert.ok(results.find(result => result.status === 'rejected').reason instanceof users.EmailUnavailableError);
});

function signupActions({ allowed = true, duplicate = false } = {}) {
  const calls = [];
  class Duplicate extends Error {}
  const action = load('actions/signup.ts', {
    '@/lib/request-rate-limit': { consumeSignupAttempt: async email => { calls.push(['limit', email]); return allowed; } },
    '@/lib/users': { EmailUnavailableError: Duplicate, registerMember: async value => { calls.push(['register', value]); if (duplicate) throw new Duplicate(); } },
    'next/headers': { headers: async () => new Headers() },
    'next/navigation': { redirect: url => { throw Error(`redirect:${url}`); } },
  }).signupAction;
  const form = new FormData();
  for (const [key, value] of Object.entries({ name: 'Member', email: ' MEMBER@EXAMPLE.COM ', password: 'member-password-123', confirmPassword: 'member-password-123', role: 'admin', userId: otherUserId })) form.set(key, value);
  return { action, calls, form };
}

test('signup action validates confirmation, ignores role input and redirects only to fixed login path', async () => {
  const { action, calls, form } = signupActions();
  await assert.rejects(action({}, form), /redirect:\/login\?registered=1/);
  assert.deepEqual(calls.map(row => row[0]), ['limit', 'register']);
  assert.deepEqual(calls[1][1], { name: 'Member', email: 'member@example.com', password: 'member-password-123' });
  const invalid = signupActions(); invalid.form.set('confirmPassword', 'different');
  const state = await invalid.action({}, invalid.form);
  assert.ok(state.fieldErrors.confirmPassword);
  assert.equal(invalid.calls.length, 0);
  assert.equal(JSON.stringify(state).includes('member-password-123'), false);
  invalid.form.set('email', new Blob(['bad']), 'input.txt');
  assert.ok((await invalid.action({}, invalid.form)).fieldErrors.email);
});

test('signup rate limit blocks registration; duplicate errors do not expose account type', async () => {
  const blocked = signupActions({ allowed: false });
  assert.match((await blocked.action({}, blocked.form)).message, /15/);
  assert.equal(blocked.calls.length, 1);
  const duplicate = signupActions({ duplicate: true });
  const state = await duplicate.action({}, duplicate.form);
  assert.equal(state.message.includes('admin'), false);
  assert.equal(state.message.includes('member@example.com'), false);
});

test('signup limiter uses shared IP and email policies and fails closed before expensive work', async () => {
  const calls = [];
  const limiter = load('lib/request-rate-limit.ts', {
    '@/lib/server-env': testEnv,
    '@/lib/contacts': { consumeContactRateLimit: async (key, max) => { calls.push({ key, max }); return max !== 5; } },
  });
  assert.equal(await limiter.consumeSignupAttempt('member@example.com', new Headers()), false);
  assert.deepEqual(calls.map(call => call.max), [3, 5]);
  assert.ok(calls.every(call => !call.key.includes('member@example.com')));
  const broken = load('lib/request-rate-limit.ts', { '@/lib/server-env': testEnv, '@/lib/contacts': { consumeContactRateLimit: async () => { throw Error('offline'); } } });
  assert.equal(await broken.consumeSignupAttempt('x@example.com', new Headers()), false);
});

test('Credentials authenticates members and legacy admins with isolated IDs and preserves short legacy passwords', async () => {
  const admin = { _id: testUserId, email: 'admin@example.com', name: 'Admin', role: 'admin', passwordHash: 'hash' };
  const member = { _id: testUserId, email: 'member@example.com', name: 'Member', role: 'user', active: true, passwordHash: 'hash' };
  const request = new Request('http://localhost/api/auth/callback/credentials');
  const legacy = authConfiguration({ admin, member });
  const adminResult = await legacy.config.providers[0].authorize({ email: ' ADMIN@EXAMPLE.COM ', password: 'short' }, request);
  assert.equal(adminResult.id, testUserId);
  assert.equal(adminResult.role, 'admin');
  assert.equal(adminResult.accountType, 'admin');
  assert.deepEqual(legacy.calls.map(row => row[0]), ['limit', 'admin', 'bcrypt']);
  const regular = authConfiguration({ member });
  const memberResult = await regular.config.providers[0].authorize({ email: 'member@example.com', password: 'member-password-123', role: 'admin' }, request);
  assert.equal(memberResult.id, `member:${testUserId}`);
  assert.equal(memberResult.role, 'user');
  assert.equal(memberResult.accountType, 'member');
  assert.deepEqual(regular.calls.map(row => row[0]), ['limit', 'admin', 'member', 'bcrypt']);
});

test('Credentials refuses incorrect, inactive and rate-limited logins without exposing account existence', async () => {
  const member = { _id: testUserId, role: 'user', active: true, passwordHash: 'hash' };
  const request = new Request('http://localhost/api/auth/callback/credentials');
  for (const options of [{ member, passwordMatches: false }, { member: { ...member, active: false } }, {}, { allowed: false, member }]) {
    const { config, calls } = authConfiguration(options);
    assert.equal(await config.providers[0].authorize({ email: 'member@example.com', password: 'member-password-123' }, request), null);
    if (options.allowed === false) assert.deepEqual(calls.map(row => row[0]), ['limit']);
  }
  const collision = authConfiguration({ admin: { _id: testUserId, role: 'admin', passwordHash: 'admin-hash' }, member, passwordMatches: false });
  assert.equal(await collision.config.providers[0].authorize({ email: 'same@example.com', password: 'wrong' }, request), null);
  assert.equal(collision.calls.some(row => row[0] === 'member'), false);
});

test('JWT and Session preserve trusted identity, accept old admin JWTs and ignore client session updates', async () => {
  const { config } = authConfiguration();
  for (const user of [{ id: testUserId, role: 'admin', accountType: 'admin' }, { id: `member:${testUserId}`, role: 'user', accountType: 'member' }]) {
    const token = config.callbacks.jwt({ token: {}, user });
    const updated = config.callbacks.jwt({ token, trigger: 'update', session: { user: { role: 'admin', id: otherUserId } } });
    assert.equal(updated.role, user.role);
    const session = await config.callbacks.session({ session: { user: {} }, token: updated });
    assert.deepEqual(session.user, user);
  }
  assert.equal((await config.callbacks.session({ session: { user: {} }, token: { id: testUserId, role: 'admin' } })).user.id, testUserId);
  assert.equal((await config.callbacks.session({ session: { user: {} }, token: { id: `member:${testUserId}`, role: 'admin', accountType: 'member' } })).user.id, '');
});

test('identity parser prevents model collisions and member access to legacy comment IDs', async () => {
  const identity = load('lib/account-identity.ts');
  assert.equal(identity.parseAccountIdentity({ id: `member:${testUserId}`, role: 'admin', accountType: 'member' }), null);
  assert.equal(identity.parseAccountIdentity({ id: testUserId, role: 'user', accountType: 'member' }), null);
  assert.deepEqual(identity.commentOwnerIds(`member:${testUserId}`), [`user:member:${testUserId}`]);
  const legacy = commentRepository(`user:${testUserId}`);
  await assert.rejects(legacy.repository.updateProjectComment({ commentId: testCommentId, projectSlug: 'portfolio', authorId: `member:${testUserId}`, content: 'attack' }), legacy.repository.ProjectCommentForbiddenError);
  const member = commentRepository(`user:member:${testUserId}`);
  await member.repository.updateProjectComment({ commentId: testCommentId, projectSlug: 'portfolio', authorId: `member:${testUserId}`, content: 'updated' });
  await member.repository.deleteProjectComment({ commentId: testCommentId, projectSlug: 'portfolio', authorId: `member:${testUserId}` });
  assert.equal(member.writes(), 2);
});

test('verified users are rechecked against the correct model; deletion, deactivation and revoked roles deny access', async () => {
  for (const exists of [true, false]) {
    let filter;
    const user = load('lib/require-user.ts', {
      '@/auth': { auth: async () => ({ user: { id: `member:${testUserId}`, role: 'user', accountType: 'member' } }) },
      '@/lib/mongodb': { connectDB: async () => {} },
      '@/models/AdminUser': { exists: async () => { throw Error('wrong model'); } },
      '@/models/User': { exists: async value => { filter = value; return exists; } },
      'next/navigation': { redirect: () => { throw Error('denied'); } },
    });
    assert.equal(Boolean(await user.getVerifiedUser()), exists);
    assert.deepEqual(filter, { _id: testUserId, role: 'user', active: true });
    if (!exists) await assert.rejects(user.requireUser(), /denied/);
  }
  const loggedOut = load('lib/require-user.ts', { '@/auth': { auth: async () => null }, '@/models/User': {}, '@/models/AdminUser': {}, 'next/navigation': { redirect: () => { throw Error('denied'); } } });
  await assert.rejects(loggedOut.requireUser(), /denied/);
});

test('members cannot execute admin guards, content actions or database management functions directly', async () => {
  const admin = load('lib/require-admin.ts', {
    '@/lib/require-user': { getVerifiedUser: async () => ({ user: { id: `member:${testUserId}`, role: 'user', accountType: 'member' } }) },
    'next/navigation': { redirect: () => { throw Error('denied'); } },
  });
  assert.equal(await admin.getVerifiedAdmin(), null);
  await assert.rejects(admin.requireAdmin(), /denied/);
  const guards = { requireAdmin: admin.requireAdmin };
  const projects = load('actions/projects.ts', { '@/lib/require-admin': guards, '@/lib/projects': {}, 'next/navigation': {} });
  for (const action of [projects.createProjectAction, projects.updateProjectAction, projects.deleteProjectAction]) await assert.rejects(action(new FormData()), /denied/);
  const data = load('lib/projects.ts', { '@/lib/require-admin': guards, '@/models/Project': {} });
  await assert.rejects(data.getAdminProjects(), /denied/);
  await assert.rejects(data.createProject({}), /denied/);
});

test('Proxy blocks anonymous/member admin page and direct POST requests while DB guards handle revocation', async () => {
  const server = { NextResponse: { next: () => ({ next: true }), redirect: url => ({ location: url.href }) } };
  for (const [token, path] of [[null, '/login'], [{ id: `member:${testUserId}`, role: 'user', accountType: 'member' }, '/'], [{ id: testUserId, role: 'admin' }, null]]) {
    const route = load('proxy.ts', { 'next-auth/jwt': { getToken: async () => token }, 'next/server': server, '@/lib/server-env': testEnv });
    for (const method of ['GET', 'POST']) {
      const result = await route.proxy({ method, url: 'https://example.com/admin/projects', nextUrl: new URL('https://example.com/admin/projects') });
      if (path) assert.equal(result.location, `https://example.com${path}`);
      else assert.equal(result.next, true);
    }
    assert.deepEqual(route.config.matcher, ['/admin/:path*', '/mypage/:path*']);
  }
});

test('auth redirects reject external, protocol-relative, credentialed and backslash URLs', () => {
  const { config } = authConfiguration();
  const baseUrl = 'https://example.com';
  for (const url of ['https://evil.test', '//evil.test', '/\\evil.test', 'javascript:alert(1)', 'https://user:pass@example.com/admin', '/path\n']) assert.equal(config.callbacks.redirect({ url, baseUrl }), baseUrl);
  assert.equal(config.callbacks.redirect({ url: '/admin', baseUrl }), `${baseUrl}/admin`);
});

test('login/logout actions use fixed redirects and do not forward submitted role or callback URLs', async () => {
  const calls = [];
  const actions = load('actions/auth.ts', {
    '@/auth': { signIn: async (...args) => { calls.push(args); }, signOut: async (...args) => { calls.push(args); } },
    'next-auth': { AuthError: class extends Error {} },
    'next/headers': { cookies: async () => ({ delete: () => {} }) },
    'next/navigation': { redirect: url => { throw Error(url); } },
  });
  const form = new FormData();
  for (const [key, value] of Object.entries({ email: ' MEMBER@EXAMPLE.COM ', password: 'member-password-123', role: 'admin', redirectTo: 'https://evil.test' })) form.set(key, value);
  await assert.rejects(actions.loginAction(form), { message: '/login' });
  assert.deepEqual(calls[0], ['credentials', { email: 'member@example.com', password: 'member-password-123', redirectTo: '/login', redirect: false }]);
  await actions.logoutAction();
  assert.deepEqual(calls[1], [{ redirectTo: '/login' }]);
});

test('login feedback warns after three consecutive failures and resets after success', async () => {
  class AuthError extends Error {}
  const jar = new Map();
  let succeeds = false;
  const actions = load('actions/auth.ts', {
    '@/auth': { signIn: async () => { if (!succeeds) throw new AuthError(); } },
    'next-auth': { AuthError },
    'next/headers': { cookies: async () => ({
      get: name => jar.has(name) ? { value: jar.get(name) } : undefined,
      set: (name, value, options) => { assert.equal(options.httpOnly, true); assert.equal(options.maxAge, 900); jar.set(name, value); },
      delete: name => jar.delete(name),
    }) },
    'next/navigation': { redirect: url => { throw Error(url); } },
  });
  const form = new FormData();
  form.set('email', 'member@example.com'); form.set('password', 'incorrect');
  for (const error of ['credentials', 'credentials', 'repeated', 'repeated']) {
    await assert.rejects(actions.loginAction(form), { message: `/login?error=${error}` });
  }
  succeeds = true;
  await assert.rejects(actions.loginAction(form), { message: '/login' });
  assert.equal(jar.size, 0);
  succeeds = false;
  await assert.rejects(actions.loginAction(form), { message: '/login?error=credentials' });
});

test('member comment and like actions use the member namespace and retain all rate-limit gates', async () => {
  const { actions, writes, checks, form } = interactionActions({ member: true });
  assert.equal((await actions.createProjectCommentAction({}, form)).status, 'success');
  assert.equal((await actions.updateProjectCommentAction({}, form)).status, 'success');
  assert.equal((await actions.deleteProjectCommentAction({}, form)).status, 'success');
  assert.equal((await actions.likeProjectAction('portfolio')).ok, true);
  assert.equal(writes[0][1].authorId, `user:member:${testUserId}`);
  assert.equal(writes[1][1].authorId, `member:${testUserId}`);
  assert.equal(writes[2][1].authorId, `member:${testUserId}`);
  assert.equal(writes[3][1][1], `user:member:${testUserId}`);
  assert.ok(checks.every(row => row[1] === `user:member:${testUserId}`));
});

test('signup form exposes four labeled fields, error descriptions and no role or password default values', () => {
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const { default: Form } = load('components/SignupForm.tsx', {
    react: { ...React, useActionState: () => [{ message: 'Check input', fieldErrors: { password: 'Invalid password' } }, '/signup'] },
    '@/actions/signup': { signupAction: () => {} },
    '@/components/FormSubmitButton': () => React.createElement('button', { type: 'submit' }, 'Submit'),
  });
  const html = renderToStaticMarkup(React.createElement(Form));
  for (const name of ['name', 'email', 'password', 'confirmPassword']) {
    assert.ok(html.includes(`name="${name}"`));
    assert.ok(html.includes(`for="signup-${name}"`));
  }
  assert.ok(html.includes('aria-describedby="password-policy password-error"'));
  assert.equal(html.includes('name="role"'), false);
  assert.equal(html.includes('value="member-password'), false);
});

// In-memory query double: exercises real permission filters and service functions.
function matchesContact(record, filter) {
  return Object.entries(filter).every(([key, value]) => {
    if (key === '$or') return value.some(item => matchesContact(record, item));
    if (key === '$and') return value.every(item => matchesContact(record, item));
    const actual = record[key];
    if (value instanceof RegExp) return value.test(actual ?? '');
    if (value && typeof value === 'object') return Object.entries(value).every(([operator, operand]) => {
      if (operator === '$ne') return actual !== operand;
      if (operator === '$exists') return (actual !== undefined) === operand;
      if (operator === '$in') return operand.includes(actual);
      if (operator === '$nin') return !operand.includes(actual);
      if (operator === '$regex') return new RegExp(operand, value.$options).test(actual ?? '');
      if (operator === '$options') return true;
      throw Error(`Unsupported test operator: ${operator}`);
    });
    return actual === value;
  });
}

const memberSession = id => ({ user: { id: `member:${id}`, role: 'user', accountType: 'member', name: 'Member', email: 'member@example.com' } });
const adminSession = { user: { id: testUserId, role: 'admin', accountType: 'admin' } };
const privateMemberContact = (overrides = {}) => ({
  _id: testCommentId, name: 'Private Name', email: 'private@example.com', category: 'development', title: 'SECRET TITLE',
  content: 'SECRET BODY', answer: 'SECRET ANSWER', status: 'answered', isPrivate: true,
  authorType: 'member', ownerId: `member:${testUserId}`, createdAt: new Date(0), updatedAt: new Date(0), ...overrides,
});
const editableContactFields = { name: 'Updated Name', email: 'updated@example.com', category: 'development', title: 'Updated Title', content: 'Updated Body', isPrivate: true };

function contactRepository(records = [], initial = {}) {
  const state = { session: null, guestAccess: false, project: null, hashes: 0, projectQueries: [], queries: [], mutations: [], ...initial };
  const query = (filter, multiple = false, mutation) => {
    let select, skip = 0, limit = Infinity;
    const chain = { select: value => { select = value; return chain; }, sort: () => chain, lean: () => chain,
      skip: value => { skip = value; return chain; }, limit: value => { limit = value; return chain; },
      exec: async () => {
        state.queries.push({ filter, select });
        let found = records.filter(record => matchesContact(record, filter));
        if (mutation) {
          if (!found.length) return null;
          state.mutations.push({ filter, mutation });
          if (mutation === 'delete') records.splice(records.indexOf(found[0]), 1);
          else {
            Object.assign(found[0], mutation.$set ?? {});
            for (const key of Object.keys(mutation.$unset ?? {})) delete found[0][key];
          }
        }
        found = found.slice(skip, skip + limit).map(record => {
          const copy = structuredClone(record);
          if (select !== '+passwordHash') delete copy.passwordHash;
          if (select && typeof select === 'object') {
            const include = Object.values(select).some(Boolean);
            for (const key of Object.keys(copy)) if (key !== '_id' && (include ? !select[key] : select[key] === 0)) delete copy[key];
          }
          return copy;
        });
        return multiple ? found : found[0] ?? null;
      },
    };
    return chain;
  };
  const model = {
    create: async value => { const record = { ...structuredClone(value), _id: 'd'.repeat(24), createdAt: new Date(0), updatedAt: new Date(0) }; records.push(record); return record; },
    findOne: filter => query(filter), findById: id => query({ _id: id }), find: filter => query(filter ?? {}, true),
    countDocuments: async filter => records.filter(record => matchesContact(record, filter)).length,
    findOneAndUpdate: (filter, update) => query(filter, false, update), findOneAndDelete: filter => query(filter, false, 'delete'),
  };
  const requireAdmin = async () => { if (state.session?.user.role !== 'admin') throw Error('admin-denied'); return state.session; };
  const mocks = {
    '@/lib/mongodb': { connectDB: async () => {} },
    '@/lib/require-user': { getVerifiedUser: async () => state.session, requireUser: async () => { if (!state.session) throw Error('login-required'); return state.session; } },
    '@/lib/require-admin': { requireAdmin }, '@/lib/contact-access': { hasContactAccess: async () => state.guestAccess },
    '@/models/Contact': model, '@/models/ContactRateLimit': {},
    '@/models/Project': { findOne: filter => ({ select: () => ({ lean: () => ({ exec: async () => { state.projectQueries.push(filter); return state.project && matchesContact(state.project, filter) ? structuredClone(state.project) : null; } }) }) }) },
    bcryptjs: { hash: async (value, cost) => { state.hashes++; assert.equal(cost, 12); return `hash:${value}`; } },
  };
  return { service: load('lib/contacts.ts', mocks), state, records, mocks };
}

test('contact model adds optional immutable ownership and snapshot fields without defaulting legacy ownership', () => {
  const model = load('models/Contact.ts').default;
  for (const key of ['ownerId', 'authorType', 'projectId', 'projectSnapshot']) assert.equal(model.schema.path(key).options.immutable, true);
  const legacy = new model({ name: 'Guest', email: 'guest@example.com', category: 'other', title: 'Old', content: 'Old' });
  assert.equal(legacy.ownerId, undefined);
  assert.equal(legacy.authorType, undefined);
  assert.ok(model.schema.indexes().some(([fields]) => fields.ownerId === 1 && fields.authorType === 1 && fields.createdAt === -1));
});

test('member contact creation assigns verified ownership and ignores submitted role, owner and snapshots', async () => {
  const fixture = contactRepository([], { session: memberSession(testUserId), project: { _id: otherUserId, title: 'Actual Project', slug: 'actual-project', category: 'Web' } });
  await fixture.service.createContact({ ...editableContactFields, projectId: otherUserId, ownerId: `member:${otherUserId}`, authorType: 'guest', role: 'admin', passwordHash: 'injected', projectSnapshot: { title: 'FAKE' } });
  const record = fixture.records[0];
  assert.equal(record.ownerId, `member:${testUserId}`);
  assert.equal(record.authorType, 'member');
  assert.equal(record.passwordHash, undefined);
  assert.equal(fixture.state.hashes, 0);
  assert.equal(record.projectId, otherUserId);
  assert.deepEqual(record.projectSnapshot, { title: 'Actual Project', slug: 'actual-project', category: 'Web' });
  assert.deepEqual(fixture.state.projectQueries, [{ _id: otherUserId, published: { $ne: false } }]);
});

test('general contacts need no project; invalid or missing selected projects are rejected before guest hashing', async () => {
  const fixture = contactRepository([], { session: memberSession(testUserId) });
  await fixture.service.createContact(editableContactFields);
  assert.equal(fixture.records[0].projectId, undefined);
  fixture.state.session = null;
  for (const projectId of [{ $ne: null }, 'bad-id', otherUserId]) await assert.rejects(fixture.service.createContact({ ...editableContactFields, password: 'guest-password', projectId }), fixture.service.InvalidContactProjectError);
  assert.equal(fixture.state.hashes, 0);
});

test('guest contact creation keeps bcrypt policy and never accepts submitted member ownership', async () => {
  const fixture = contactRepository();
  await fixture.service.createContact({ ...editableContactFields, password: 'guest-password', ownerId: `member:${testUserId}`, authorType: 'member' });
  assert.equal(fixture.records[0].ownerId, undefined);
  assert.equal(fixture.records[0].authorType, 'guest');
  assert.equal(fixture.records[0].passwordHash, 'hash:guest-password');
  assert.equal(fixture.state.hashes, 1);
  await assert.rejects(fixture.service.createContact({ ...editableContactFields, password: 'short' }));
});

test('member A reads own private contact; member B, guest and borrowed guest cookies cannot read or edit it', async () => {
  const fixture = contactRepository([privateMemberContact()], { session: memberSession(testUserId) });
  const view = await fixture.service.getContactView(testCommentId);
  assert.equal(view.kind, 'readable'); assert.equal(view.canManage, true);
  assert.equal(view.contact.content, 'SECRET BODY');
  assert.equal(view.contact.email, undefined); assert.equal(view.contact.ownerId, undefined);
  for (const session of [memberSession(otherUserId), null]) {
    fixture.state.session = session; fixture.state.guestAccess = true;
    assert.equal(await fixture.service.getContactView(testCommentId), null);
    assert.equal(await fixture.service.getEditableContact(testCommentId), null);
  }
  assert.equal(await fixture.service.getContactView('e'.repeat(24)), null);
  // The rejected private document was filtered in the DB, not returned and hidden in JSX.
  assert.ok(fixture.state.queries.filter(row => row.select?.email === 0).every(row => row.filter.$or || row.filter._id));
});

test('private member contacts never enter public lists or searches; guest lock placeholders contain no secrets', async () => {
  const guest = privateMemberContact({ _id: otherUserId, authorType: undefined, ownerId: undefined, passwordHash: 'old-hash' });
  const visible = privateMemberContact({ _id: 'f'.repeat(24), isPrivate: false, title: 'Public title', content: 'Public content' });
  const fixture = contactRepository([privateMemberContact(), guest, visible]);
  const list = await fixture.service.getPublicContacts({ page: 1, query: '' });
  assert.equal(list.contacts.length, 2);
  assert.equal(list.contacts.some(contact => contact.id === testCommentId), false);
  assert.equal(JSON.stringify(list).includes('SECRET'), false);
  assert.equal(JSON.stringify(list).includes('private@example.com'), false);
  const search = await fixture.service.getPublicContacts({ page: 1, query: 'SECRET' });
  assert.equal(search.totalItems, 0);
  const locked = await fixture.service.getContactView(otherUserId);
  assert.deepEqual(locked, { kind: 'locked', id: otherUserId });
});

test('own contact pagination derives owner exclusively from verified session and recomputes on each request', async () => {
  const fixture = contactRepository([privateMemberContact(), privateMemberContact({ _id: otherUserId, ownerId: `member:${otherUserId}`, title: 'B ONLY' })], { session: memberSession(testUserId) });
  assert.equal((await fixture.service.getOwnContacts()).contacts[0].title, 'SECRET TITLE');
  fixture.state.session = memberSession(otherUserId);
  const own = await fixture.service.getOwnContacts();
  assert.equal(own.contacts.length, 1); assert.equal(own.contacts[0].title, 'B ONLY');
  assert.equal(JSON.stringify(own).includes('SECRET'), false);
  assert.equal(own.contacts[0].email, undefined);
  fixture.state.session = null;
  await assert.rejects(fixture.service.getOwnContacts(), /login-required/);
});

test('member contact writes include ownership and reject foreign/deleted-account requests; protected fields survive', async () => {
  const original = privateMemberContact({ projectId: otherUserId, projectSnapshot: { title: 'Original Project', slug: 'original', category: 'Web' } });
  const fixture = contactRepository([original], { session: memberSession(otherUserId), guestAccess: true });
  await assert.rejects(fixture.service.updateContactByAuthor(testCommentId, editableContactFields), fixture.service.ContactNotFoundError);
  await assert.rejects(fixture.service.deleteContact(testCommentId), fixture.service.ContactNotFoundError);
  fixture.state.session = memberSession(testUserId);
  await fixture.service.updateContactByAuthor(testCommentId, { ...editableContactFields, ownerId: `member:${otherUserId}`, authorType: 'guest', answer: 'injected', projectSnapshot: { title: 'FAKE' } });
  assert.equal(original.ownerId, `member:${testUserId}`); assert.equal(original.authorType, 'member');
  assert.equal(original.answer, 'SECRET ANSWER'); assert.equal(original.projectSnapshot.title, 'Original Project');
  assert.ok(fixture.state.mutations[0].filter.$or.some(filter => filter.ownerId === `member:${testUserId}`));
  fixture.state.session = null; // Models a failed DB account verification after deletion/deactivation.
  await assert.rejects(fixture.service.deleteContact(testCommentId), fixture.service.ContactNotFoundError);
  fixture.state.session = memberSession(testUserId);
  await fixture.service.deleteContact(testCommentId);
  assert.equal(fixture.records.length, 0);
});

test('legacy guest password access remains compatible and cannot authorize any member contact', async () => {
  const guest = privateMemberContact({ _id: otherUserId, authorType: undefined, ownerId: undefined, passwordHash: 'old-hash' });
  const fixture = contactRepository([guest, privateMemberContact()], { guestAccess: true });
  assert.equal((await fixture.service.getContactView(otherUserId)).kind, 'readable');
  assert.equal((await fixture.service.getContactView(otherUserId)).canManage, true);
  assert.equal(await fixture.service.getContactPasswordHash(otherUserId), 'old-hash');
  assert.equal(await fixture.service.getContactPasswordHash(testCommentId), null);
  await fixture.service.updateContactByAuthor(otherUserId, editableContactFields);
  await fixture.service.deleteContact(otherUserId);
  assert.equal(fixture.records.length, 1);
});

test('guest contact HMAC cookie accepts old tokens, detects tampering and retains original cookie path', async () => {
  const { createHmac } = require('node:crypto');
  const expires = String(Math.floor(Date.now() / 1000) + 3600);
  let value = `${expires}.${createHmac('sha256', testSecret).update(`${testCommentId}.${expires}`).digest('hex')}`;
  let saved;
  const access = load('lib/contact-access.ts', { '@/lib/server-env': testEnv,
    'next/headers': { cookies: async () => ({ get: () => ({ value }), set: (...args) => { saved = args; } }) },
  });
  assert.equal(await access.hasContactAccess(testCommentId), true);
  value += '.extra'; assert.equal(await access.hasContactAccess(testCommentId), false);
  await access.grantContactAccess(testCommentId);
  assert.equal(saved[2].httpOnly, true); assert.equal(saved[2].sameSite, 'lax'); assert.equal(saved[2].path, '/contact');
  value = saved[1]; assert.equal(await access.hasContactAccess(testCommentId), true);
  await access.clearContactAccess(testCommentId);
  assert.equal(saved[2].maxAge, 0); assert.equal(saved[2].path, '/contact');
});

test('verified admins can read and answer contacts; revoked admins cannot read, answer or delete', async () => {
  const fixture = contactRepository([privateMemberContact()], { session: adminSession });
  assert.equal((await fixture.service.getContactView(testCommentId)).isAdmin, true);
  assert.equal((await fixture.service.getAdminContact(testCommentId)).email, 'private@example.com');
  await fixture.service.saveContactAnswer(testCommentId, 'Admin answer');
  assert.equal(fixture.records[0].answer, 'Admin answer');
  await fixture.service.deleteContactAnswer(testCommentId);
  assert.equal(fixture.records[0].answer, undefined);
  fixture.state.session = null;
  assert.equal(await fixture.service.getContactView(testCommentId), null);
  await assert.rejects(fixture.service.getAdminContact(testCommentId), /admin-denied/);
  await assert.rejects(fixture.service.saveContactAnswer(testCommentId, 'attack'), /admin-denied/);
  await assert.rejects(fixture.service.deleteContactAnswer(testCommentId), /admin-denied/);
  await assert.rejects(fixture.service.deleteContact(testCommentId), fixture.service.ContactNotFoundError);
});

test('project changes or deletion never rewrite an existing contact snapshot', async () => {
  const fixture = contactRepository([], { session: memberSession(testUserId), project: { _id: otherUserId, title: 'Original Project', slug: 'original', category: 'Web' } });
  const id = await fixture.service.createContact({ ...editableContactFields, projectId: otherUserId });
  fixture.state.project.title = 'Changed Project';
  assert.equal((await fixture.service.getContactView(id)).contact.projectSnapshot.title, 'Original Project');
  fixture.state.project = null;
  await fixture.service.updateContactByAuthor(id, { ...editableContactFields, title: 'Edited contact', projectId: testUserId, projectSnapshot: { title: 'Changed' } });
  assert.equal((await fixture.service.getContactView(id)).contact.projectSnapshot.title, 'Original Project');
  assert.equal(fixture.records[0].projectId, otherUserId);
});

function contactActions(fixture, allowed = true) {
  const calls = [];
  const actions = load('actions/contacts.ts', {
    '@/auth': { auth: async () => fixture.state.session },
    '@/lib/require-user': fixture.mocks['@/lib/require-user'], '@/lib/require-admin': fixture.mocks['@/lib/require-admin'],
    '@/lib/contacts': fixture.service,
    '@/lib/contact-access': { grantContactAccess: async id => calls.push(['grant', id]), clearContactAccess: async () => {} },
    '@/lib/request-rate-limit': { consumeContactOperation: async (...args) => { calls.push(['limit', ...args]); return allowed; }, getClientFingerprint: () => 'test-address' },
    'next/headers': { headers: async () => new Headers() },
    'next/cache': { revalidatePath: path => calls.push(['revalidate', path]) },
    'next/navigation': { redirect: url => { throw Error(`redirect:${url}`); }, notFound: () => { throw Error('404'); } },
  });
  const form = new FormData();
  for (const [key, value] of Object.entries({ ...editableContactFields, isPrivate: 'on', privacy: 'on', id: testCommentId, ownerId: `member:${otherUserId}`, authorId: otherUserId, userId: otherUserId, role: 'admin', authorType: 'guest', projectTitle: 'FAKE' })) form.set(key, String(value));
  return { actions, calls, form };
}

test('contact creation Action assigns member ownership without password, ignores forged fields and refreshes own list', async () => {
  const fixture = contactRepository([], { session: memberSession(testUserId) });
  const { actions, calls, form } = contactActions(fixture);
  await assert.rejects(actions.submitContactAction({}, form), /redirect:\/contact\/d{24}/);
  assert.equal(fixture.records[0].ownerId, `member:${testUserId}`);
  assert.equal(fixture.records[0].passwordHash, undefined);
  assert.equal(fixture.records[0].authorType, 'member');
  assert.equal(calls.some(row => row[0] === 'grant'), false);
  assert.equal(calls[0][1], 'create'); assert.equal(calls[0][2], `member:${testUserId}`);
  assert.ok(calls.some(row => row[0] === 'revalidate' && row[1] === '/mypage/contacts'));
});

test('contact Action rejects missing guest passwords, malformed project IDs and rate limits before hashes/writes', async () => {
  const fixture = contactRepository();
  const invalid = contactActions(fixture);
  assert.ok((await invalid.actions.submitContactAction({}, invalid.form)).fieldErrors.password);
  assert.equal(invalid.calls.length, 0);
  invalid.form.set('password', 'guest-password');
  invalid.form.set('projectId', new Blob(['bad']), 'bad.txt');
  assert.ok((await invalid.actions.submitContactAction({}, invalid.form)).fieldErrors.projectId);
  invalid.form.delete('projectId');
  const blocked = contactActions(fixture, false); blocked.form.set('password', 'guest-password');
  assert.equal((await blocked.actions.submitContactAction({}, blocked.form)).status, 'error');
  assert.equal(fixture.state.hashes, 0); assert.equal(fixture.records.length, 0);
  await assert.rejects(invalid.actions.submitContactAction({}, invalid.form), /redirect:\/contact/);
  assert.ok(invalid.calls.some(row => row[0] === 'grant'));
});

test('forged direct contact update/delete Actions fail with 404; member mutations use account limits', async () => {
  const fixture = contactRepository([privateMemberContact()], { session: memberSession(otherUserId), guestAccess: true });
  const attack = contactActions(fixture);
  await assert.rejects(attack.actions.updateOwnContactAction(attack.form), /404/);
  await assert.rejects(attack.actions.deleteOwnContactAction(attack.form), /404/);
  assert.equal(fixture.state.mutations.length, 0);
  fixture.state.session = memberSession(testUserId);
  const blocked = contactActions(fixture, false);
  await assert.rejects(blocked.actions.updateOwnContactAction(blocked.form), /too-many-attempts/);
  assert.equal(fixture.state.mutations.length, 0);
  const owner = contactActions(fixture);
  await assert.rejects(owner.actions.updateOwnContactAction(owner.form), /redirect:\/contact/);
  assert.equal(fixture.records[0].ownerId, `member:${testUserId}`);
  assert.ok(owner.calls.some(row => row[0] === 'limit' && row[1] === 'update' && row[2] === `member:${testUserId}`));
  await assert.rejects(owner.actions.deleteOwnContactAction(owner.form), /redirect:\/contact$/);
  assert.equal(fixture.records.length, 0);
});

test('guest password unlock Action keeps throttling before bcrypt and refuses member password access', async () => {
  const calls = [];
  const events = [];
  let hash = 'old-hash'; let allowed = true; let unavailable = false;
  const actions = load('actions/contacts.ts', {
    '@/auth': {}, '@/lib/require-user': {}, '@/lib/require-admin': {},
    '@/lib/contacts': { consumeContactRateLimit: async (key, max) => { calls.push(['limit', key, max]); if (unavailable) throw Error('offline'); return allowed; }, getContactPasswordHash: async () => hash },
    '@/lib/security-events': { recordSecurityEvent: async input => { events.push(input); return { stored: false }; } },
    '@/lib/request-rate-limit': { getClientFingerprint: () => 'address' },
    '@/lib/contact-access': { grantContactAccess: async id => calls.push(['grant', id]) },
    bcryptjs: { compare: async () => { calls.push(['bcrypt']); return true; } },
    'next/headers': { headers: async () => new Headers() },
    'next/navigation': { redirect: url => { throw Error(url); }, notFound: () => { throw Error('404'); } },
  });
  const form = new FormData(); form.set('id', testCommentId); form.set('password', 'guest-password');
  await assert.rejects(actions.unlockContactAction(form), new RegExp(`/contact/${testCommentId}$`));
  assert.deepEqual(calls.map(row => row[0]), ['limit', 'bcrypt', 'grant']);
  assert.equal(calls[0][2], 10);
  calls.length = 0; allowed = false;
  await assert.rejects(actions.unlockContactAction(form), /too-many-attempts/);
  assert.equal(calls.some(row => row[0] === 'bcrypt'), false);
  assert.equal(events.at(-1).code, 'rate_limited');
  unavailable = true;
  await assert.rejects(actions.unlockContactAction(form), /too-many-attempts/);
  assert.equal(events.at(-1).code, 'rate_check_failed');
  assert.equal(calls.some(row => row[0] === 'bcrypt'), false);
  unavailable = false;
  allowed = true; hash = null;
  await assert.rejects(actions.unlockContactAction(form), /404/);
});

test('contact creation/update/delete limiter preserves guest bucket and applies account/IP limits, including failure', async () => {
  const calls = [];
  const limiter = load('lib/request-rate-limit.ts', {
    '@/lib/server-env': testEnv,
    '@/lib/contacts': { consumeContactRateLimit: async (key, max) => { calls.push({ key, max }); return true; } },
  });
  for (const operation of ['create', 'update', 'delete']) assert.equal(await limiter.consumeContactOperation(operation, `member:${testUserId}`, new Headers()), true);
  assert.deepEqual(calls.map(row => row.max), [5, 5, 40, 20, 20, 10]);
  assert.ok(calls.every(row => !row.key.includes(testUserId)));
  const guestCalls = calls.length;
  await limiter.consumeContactOperation('create', undefined, new Headers());
  assert.equal(calls.length, guestCalls + 1); assert.equal(calls[guestCalls].key, calls[0].key);
  const broken = load('lib/request-rate-limit.ts', { '@/lib/server-env': testEnv, '@/lib/contacts': { consumeContactRateLimit: async () => { throw Error('offline'); } } });
  assert.equal(await broken.consumeContactOperation('create', undefined, new Headers()), false);
});

function contactDetailModule(fixture) {
  return load('app/contact/[id]/page.tsx', {
    '@/lib/contacts': fixture.service, '@/actions/contacts': {},
    '@/components/DeleteContactAnswerButton': () => null, '@/components/DeleteContactButton': () => null, '@/components/DeleteOwnContactButton': () => null,
    'next/link': () => null,
    'next/navigation': { notFound: () => { throw Error('404'); } },
  });
}

test('private member detail and metadata return the same 404 as missing contacts; guest lock remains renderable', async () => {
  const fixture = contactRepository([privateMemberContact()], { session: memberSession(otherUserId) });
  const page = contactDetailModule(fixture);
  const props = { params: Promise.resolve({ id: testCommentId }), searchParams: Promise.resolve({}) };
  await assert.rejects(page.default(props), /404/);
  await assert.rejects(page.generateMetadata(props), /404/);
  await assert.rejects(page.default({ ...props, params: Promise.resolve({ id: 'f'.repeat(24) }) }), /404/);
  fixture.records[0].authorType = undefined; delete fixture.records[0].ownerId;
  const { renderToStaticMarkup } = require('react-dom/server');
  const html = renderToStaticMarkup(await page.default(props));
  assert.ok(html.includes('name="password"'));
  for (const secret of ['SECRET TITLE', 'SECRET BODY', 'SECRET ANSWER', 'private@example.com']) assert.equal(html.includes(secret), false);
  assert.equal((await page.generateMetadata(props)).robots.index, false);
});

test('private contact routes stay dynamic and repeated reads do not reuse another account response', async () => {
  const fixture = contactRepository([privateMemberContact()], { session: memberSession(testUserId) });
  const page = contactDetailModule(fixture);
  assert.equal(page.dynamic, 'force-dynamic');
  const first = await fixture.service.getContactView(testCommentId);
  assert.equal(first.kind, 'readable');
  fixture.state.session = memberSession(otherUserId);
  assert.equal(await fixture.service.getContactView(testCommentId), null);
  fixture.state.session = null;
  assert.equal(await fixture.service.getContactView(testCommentId), null);
  const ownPage = load('app/mypage/contacts/page.tsx', { '@/lib/contacts': fixture.service, 'next/link': () => null });
  assert.equal(ownPage.dynamic, 'force-dynamic');
  await assert.rejects(ownPage.default({ searchParams: Promise.resolve({ ownerId: `member:${testUserId}` }) }), /login-required/);
});

test('sidebar navigation retains nested active states and only links to implemented public pages', () => {
  const { isNavigationActive } = load('lib/navigation.ts');
  const { mainNavigation } = load('data/site.ts');
  for (const root of ['/projects', '/experiences', '/devlog', '/contact']) assert.equal(isNavigationActive(`${root}/actual`, root), true);
  assert.equal(isNavigationActive('/projects-extra', '/projects'), false);
  assert.equal(isNavigationActive('/about', '/'), false);
  assert.equal(isNavigationActive('/', '/'), true);
  assert.deepEqual(mainNavigation.map(item => item.href), ['/', '/about', '/projects', '/experiences', '/guestbook', '/contact']);
  for (const item of mainNavigation) assert.ok(fs.existsSync(path.join(__dirname, '..', 'app', item.href.slice(1), 'page.tsx')));
});

function headerMocks(extra = {}) {
  const React = require('react');
  return {
    '@/img/프로필.jpg': { src: '/test-original-profile.jpg', width: 100, height: 150 },
    '@/actions/auth': { logoutAction: () => {} },
    '@/components/FormSubmitButton': ({ children }) => React.createElement('button', { type: 'submit' }, children),
    'next/navigation': { usePathname: () => '/projects/actual' },
    'next/link': ({ children, ...props }) => React.createElement('a', props, children),
    'next/image': ({ src, alt }) => React.createElement('img', { src: typeof src === 'object' ? src.src : src, alt }),
    ...extra,
  };
}

test('sidebar renders correct guest/member/admin controls and escapes public profile text', () => {
  const React = require('react'); const { renderToStaticMarkup } = require('react-dom/server');
  const { default: Header } = load('components/Header.tsx', headerMocks());
  for (const [props, visible, hidden] of [
    [{}, ['href="/login"', 'href="/signup"'], ['href="/admin"', 'href="/mypage/contacts"']],
    [{ signedIn: true }, ['href="/mypage/contacts"', '로그아웃'], ['href="/admin"', 'href="/signup"']],
    [{ signedIn: true, isAdmin: true }, ['href="/admin"', '로그아웃'], ['href="/mypage/contacts"', 'href="/signup"']],
  ]) {
    const markup = renderToStaticMarkup(React.createElement(Header, { ...props, name: '<script>unsafe</script>' }));
    for (const text of visible) assert.ok(markup.includes(text));
    for (const text of hidden) assert.equal(markup.includes(text), false);
    assert.ok(markup.includes('aria-current="page"'));
    assert.ok(markup.includes('href="/notices"'));
    assert.equal(markup.includes('<script>unsafe'), false);
    assert.ok(markup.includes('sidebar-avatar-icon'));
    assert.equal(markup.includes('/test-original-profile.jpg'), false);
  }
});

test('mobile sidebar locks background, traps focus, handles Escape and restores original state', () => {
  const React = require('react');
  const effects = [], updates = [], listeners = new Map();
  const content = { inert: false };
  const fakeDocument = { body: { style: { overflow: 'auto' } }, activeElement: null,
    getElementById: () => content,
    addEventListener: (name, callback) => listeners.set(name, callback),
    removeEventListener: name => listeners.delete(name),
  };
  const first = { offsetParent: {}, focus: () => { fakeDocument.activeElement = first; } };
  const last = { offsetParent: {}, focus: () => { fakeDocument.activeElement = last; } };
  let triggerFocused = false; let refIndex = 0;
  const refs = [{ current: { querySelectorAll: () => [first, last] } }, { current: { focus: () => { triggerFocused = true; } } }];
  const { default: Header } = load('components/Header.tsx', headerMocks({ react: {
    ...React, useEffect: callback => effects.push(callback), useState: () => [true, value => updates.push(value)],
    useRef: () => refs[refIndex++], useSyncExternalStore: () => true,
  } }));
  const previous = { window: global.window, document: global.document };
  try {
    global.document = fakeDocument;
    global.window = { matchMedia: () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }) };
    Header({});
    const cleanups = effects.map(effect => effect());
    assert.equal(content.inert, true); assert.equal(fakeDocument.body.style.overflow, 'hidden');
    assert.equal(fakeDocument.activeElement, first);
    let prevented = 0;
    listeners.get('keydown')({ key: 'Tab', shiftKey: true, preventDefault: () => prevented++ });
    assert.equal(fakeDocument.activeElement, last);
    listeners.get('keydown')({ key: 'Tab', shiftKey: false, preventDefault: () => prevented++ });
    assert.equal(fakeDocument.activeElement, first);
    listeners.get('keydown')({ key: 'Escape', preventDefault: () => prevented++ });
    assert.equal(updates.at(-1), false); assert.equal(triggerFocused, true); assert.equal(prevented, 3);
    cleanups.forEach(cleanup => cleanup?.());
    assert.equal(content.inert, false); assert.equal(fakeDocument.body.style.overflow, 'auto');
    assert.equal(listeners.size, 0);
  } finally {
    for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete global[key]; else global[key] = value; }
  }
});

test('Hero reduced-motion mode uses stable accessible text and does not start typing timers', () => {
  const React = require('react'); const effects = [];
  const { default: Typing } = load('components/HeroTyping.tsx', { react: { ...React,
    useSyncExternalStore: () => true, useEffect: effect => effects.push(effect),
    useState: value => [value, () => { throw Error('no animation updates'); }],
  } });
  const { renderToStaticMarkup } = require('react-dom/server');
  const markup = renderToStaticMarkup(React.createElement(Typing));
  assert.ok(markup.includes('성장중인 초보 개발자'));
  assert.ok(markup.includes('aria-hidden="true"'));
  assert.equal(effects[0](), undefined);
});

test('contact UI retains account/guest password distinction, project selection and submission lock', () => {
  const React = require('react'); const { renderToStaticMarkup } = require('react-dom/server');
  const { default: Form } = load('components/ContactForm.tsx', {
    react: { ...React, useActionState: () => [{ message: '' }, '/contact/new', true] },
    'react-dom': { useFormStatus: () => ({ pending: true }) }, '@/actions/contacts': {},
  });
  const guest = renderToStaticMarkup(React.createElement(Form, { projects: [{ id: testUserId, title: '<Unsafe>' }] }));
  const member = renderToStaticMarkup(React.createElement(Form, { signedIn: true }));
  assert.ok(guest.includes('name="password"')); assert.equal(member.includes('name="password"'), false);
  assert.ok(guest.includes('name="projectId"')); assert.ok(guest.includes('&lt;Unsafe&gt;'));
  assert.ok(guest.includes('disabled=""')); assert.ok(member.includes('aria-busy="true"'));
});

function adminRepository(initial = {}) {
  const state = { allowed: true, guardCalls: 0, writes: [], queries: [], ...initial };
  const stores = { User: [], Notice: [], Contact: [], Project: [], Experience: [], Post: [], GuestbookEntry: [], ProjectComment: [], ...initial.stores };
  const mocks = {
    '@/lib/mongodb': { connectDB: async () => { if (state.dbFails) throw Error('db-unavailable'); } },
    '@/lib/require-admin': { requireAdmin: async () => { state.guardCalls++; if (!state.allowed || state.revokeAt === state.guardCalls) throw Error('admin-denied'); return adminSession; } },
  };
  for (const [name, records] of Object.entries(stores)) {
    const find = (filter = {}) => {
      let projection, skip = 0, limit = Infinity;
      const chain = { select: value => { projection = value; return chain; }, sort: () => chain, lean: () => chain,
        skip: value => { skip = value; return chain; }, limit: value => { limit = value; return chain; }, exec: async () => {
          state.queries.push({ name, filter, projection, skip, limit });
          return records.filter(record => matchesContact(record, filter)).slice(skip, skip + limit).map(record => Object.fromEntries(Object.entries(structuredClone(record)).filter(([key]) => !projection || key === '_id' || projection[key])));
        } };
      return chain;
    };
    mocks[`@/models/${name}`] = {
      find, countDocuments: async filter => records.filter(record => matchesContact(record, filter)).length,
      create: async fields => { state.writes.push({ name, fields }); records.push({ ...fields, _id: testCommentId, createdAt: new Date(0), updatedAt: new Date(0) }); },
      updateOne: async (filter, update) => { const doc = records.find(record => matchesContact(record, filter)); if (!doc) return { matchedCount: 0 }; state.writes.push({ name, filter, update }); Object.assign(doc, update.$set); return { matchedCount: 1 }; },
      deleteOne: async filter => { const index = records.findIndex(record => matchesContact(record, filter)); if (index < 0) return { deletedCount: 0 }; records.splice(index, 1); state.writes.push({ name, filter }); return { deletedCount: 1 }; },
    };
  }
  return { state, stores, mocks, service: load('lib/admin-management.ts', mocks) };
}

test('admin list query rejects operators, arrays, oversized searches and invalid page numbers; regex is literal', () => {
  const { adminQuery, adminReturn } = load('lib/admin-query.ts');
  for (const q of [{ $ne: '' }, ['hello'], 'x'.repeat(81)]) assert.equal(adminQuery({ q }).q, '');
  for (const page of ['0', '-1', 'NaN', '1.5', '100000', ['2']]) assert.equal(adminQuery({ page }).page, 1);
  const query = adminQuery({ q: 'a.*[x]', page: '2' });
  assert.equal(query.page, 2); assert.ok(query.regex.test('a.*[x]')); assert.equal(query.regex.test('anything'), false);
  const data = new FormData(); data.set('returnTo', 'https://evil.example'); assert.equal(adminReturn(data), '/about');
  data.set('returnTo', '/admin/content'); assert.equal(adminReturn(data), '/admin/content');
});

test('all new admin data access functions reject denied accounts before database reads or writes', async () => {
  const fixture = adminRepository({ allowed: false });
  for (const name of ['getAdminDashboard', 'getAdminMembers', 'getAdminNotices', 'getAdminContactPage']) await assert.rejects(fixture.service[name]({}), /admin-denied/);
  await assert.rejects(fixture.service.setMemberActive(testUserId, false), /admin-denied/);
  await assert.rejects(fixture.service.saveAdminNotice(undefined, 'Title', 'Body'), /admin-denied/);
  await assert.rejects(fixture.service.deleteAdminNotice(testUserId), /admin-denied/);
  assert.equal(fixture.state.queries.length, 0); assert.equal(fixture.state.writes.length, 0);
});

test('new admin Actions independently reject anonymous, member and revoked-admin direct invocation', async () => {
  for (const account of ['anonymous', 'member', 'revoked-admin']) {
    const fixture = adminRepository({ allowed: false });
    const actions = load('actions/admin-management.ts', { ...fixture.mocks, '@/lib/admin-management': fixture.service });
    for (const action of Object.values(actions)) await assert.rejects(action(new FormData()), /admin-denied/, account);
    assert.equal(fixture.state.writes.length, 0);
  }
});

test('member listing uses role filter, escaped nickname/email search, bounded pagination and secret-free DTO', async () => {
  const users = Array.from({ length: 22 }, (_, index) => ({ _id: String(index).padStart(24, '0'), role: 'user', active: true, name: 'a.*', email: 'member@example.com', passwordHash: 'SECRET', token: 'SECRET', createdAt: new Date(0) }));
  users.push({ ...users[0], role: 'admin' });
  const fixture = adminRepository({ stores: { User: users } });
  const result = await fixture.service.getAdminMembers({ q: 'a.*', page: '99999' });
  assert.equal(result.total, 22); assert.equal(result.pages, 2); assert.equal(result.page, 2); assert.equal(result.items.length, 2);
  assert.deepEqual(Object.keys(result.items[0]).sort(), ['id', 'name', 'email', 'active', 'createdAt'].sort());
  assert.ok(!JSON.stringify(result).includes('SECRET'));
  const query = fixture.state.queries[0]; assert.equal(query.filter.role, 'user'); assert.equal(query.skip, 20); assert.equal(query.limit, 20); assert.equal(query.projection.passwordHash, undefined);
});

test('member status changes only active, preserves protected fields and cannot target administrator accounts', async () => {
  const member = { _id: testUserId, role: 'user', name: 'Member', active: true, passwordHash: 'HASH', createdAt: new Date(0) };
  const fixture = adminRepository({ stores: { User: [member] } });
  await fixture.service.setMemberActive(testUserId, false); assert.equal(member.active, false);
  await fixture.service.setMemberActive(testUserId, true); assert.equal(member.active, true);
  assert.equal(member.role, 'user'); assert.equal(member.passwordHash, 'HASH');
  assert.deepEqual(fixture.state.writes[0].filter, { _id: testUserId, role: 'user' });
  assert.deepEqual(fixture.state.writes[0].update, { $set: { active: false } });
  for (const id of [null, {}, 'member:' + testUserId, 'bad']) await assert.rejects(fixture.service.setMemberActive(id, false), /Invalid/);
  await assert.rejects(fixture.service.setMemberActive(testUserId, 'false'), /Invalid/);
  member.role = 'admin'; await assert.rejects(fixture.service.setMemberActive(testUserId, false), /not found/);
});

test('member status Action ignores role, password and user-type fields and refreshes dashboard', async () => {
  const member = { _id: testUserId, role: 'user', active: true, passwordHash: 'HASH' };
  const fixture = adminRepository({ stores: { User: [member] } }), paths = [];
  const actions = load('actions/admin-management.ts', { ...fixture.mocks, '@/lib/admin-management': fixture.service, 'next/cache': { revalidatePath: path => paths.push(path) }, 'next/navigation': { redirect: path => { throw Error(path); } } });
  const data = new FormData(); for (const [key, value] of Object.entries({ id: testUserId, active: 'false', role: 'admin', passwordHash: 'INJECTED', accountType: 'admin' })) data.set(key, value);
  await assert.rejects(actions.changeMemberActiveAction(data), /saved=1/);
  assert.equal(member.active, false); assert.equal(member.role, 'user'); assert.equal(member.passwordHash, 'HASH');
  assert.ok(paths.includes('/admin')); assert.ok(paths.includes('/admin/users'));
});

test('revoked admin is denied again immediately before member and notice mutations', async () => {
  for (const operation of [f => f.setMemberActive(testUserId, false), f => f.saveAdminNotice(undefined, 'Title', 'Body'), f => f.deleteAdminNotice(testUserId)]) {
    const fixture = adminRepository({ revokeAt: 2 });
    await assert.rejects(operation(fixture.service), /admin-denied/); assert.equal(fixture.state.writes.length, 0);
  }
});

test('notice CRUD preserves plain text, timestamps and IDs; validates types, lengths and protected update fields', async () => {
  const fixture = adminRepository();
  await fixture.service.saveAdminNotice(undefined, '<script>unsafe</script>', 'Plain\ntext');
  let result = await fixture.service.getAdminNotices({}); assert.equal(result.items[0].title, '<script>unsafe</script>'); assert.equal(result.items[0].createdAt, new Date(0).toISOString());
  await fixture.service.saveAdminNotice(testCommentId, 'Updated', 'Updated body');
  result = await fixture.service.getAdminNotices({}); assert.equal(result.items[0].id, testCommentId); assert.equal(result.items[0].content, 'Updated body');
  assert.deepEqual(fixture.state.writes[1].update, { $set: { title: 'Updated', content: 'Updated body' } });
  for (const [title, body] of [[{}, 'body'], ['Title', {}], ['', 'body'], ['t'.repeat(161), 'body'], ['Title', 'x'.repeat(10001)]]) await assert.rejects(fixture.service.saveAdminNotice(undefined, title, body), /Invalid/);
  await assert.rejects(fixture.service.saveAdminNotice({ $ne: '' }, 'Title', 'Body'), /Invalid/);
  await fixture.service.deleteAdminNotice(testCommentId); assert.equal((await fixture.service.getAdminNotices({})).total, 0);
});

test('notice Actions invalidate public/admin lists and never forward submitted fields', async () => {
  let written; const paths = [];
  const actions = load('actions/admin-management.ts', { '@/lib/require-admin': { requireAdmin: async () => adminSession }, '@/lib/admin-management': { saveAdminNotice: async (...args) => { written = args; }, deleteAdminNotice: async id => { written = id; } }, 'next/cache': { revalidatePath: path => paths.push(path) }, 'next/navigation': { redirect: path => { throw Error(path); } } });
  const data = new FormData(); data.set('title', 'Title'); data.set('content', 'Body'); data.set('role', 'admin'); data.set('$set', 'FORGED');
  await assert.rejects(actions.saveNoticeAction(data), /saved=1/); assert.deepEqual(written, [undefined, 'Title', 'Body']); assert.ok(paths.includes('/notices'));
  data.set('id', testCommentId); await assert.rejects(actions.deleteNoticeAction(data), /saved=1/); assert.equal(written, testCommentId);
});

test('admin contacts filter title, legacy author type, privacy and answered status without returning private bodies', async () => {
  const fixture = adminRepository({ stores: { Contact: [privateMemberContact({ title: 'a.*' }), privateMemberContact({ _id: otherUserId, authorType: undefined, status: 'completed', title: 'Guest' })] } });
  const member = await fixture.service.getAdminContactPage({ q: 'a.*', author: 'member', status: 'answered', privacy: 'private' });
  assert.equal(member.total, 1); assert.equal(member.items[0].member, true);
  for (const key of ['email', 'content', 'answer', 'ownerId', 'passwordHash']) assert.equal(member.items[0][key], undefined);
  const guest = await fixture.service.getAdminContactPage({ author: 'guest', status: 'answered' }); assert.equal(guest.total, 1); assert.equal(guest.items[0].member, false);
});

test('dashboard counts actual records, limits recent projections and propagates database failures instead of zero', async () => {
  const fixture = adminRepository({ stores: { Project: [{ _id: testUserId, title: 'Real', createdAt: new Date(0), secret: 'PROJECT_PRIVATE_PAYLOAD' }], User: [{ role: 'user', active: true }, { role: 'user', active: false }], Contact: [privateMemberContact({ status: 'pending' })] } });
  const data = await fixture.service.getAdminDashboard();
  assert.deepEqual(data.counts, { projects: 1, experiences: 0, notices: 0, members: 2, active: 1, inactive: 1, contacts: 1, pending: 1, posts: 0, publishedPosts: 0, draftPosts: 0, guestbook: 0, visibleGuestbook: 0, hiddenGuestbook: 0, comments: 0, hiddenComments: 0 });
  assert.equal(data.recentProjects[0].title, 'Real'); assert.ok(!JSON.stringify(data).includes('PROJECT_PRIVATE_PAYLOAD')); assert.ok(fixture.state.queries.every(query => query.limit === 5));
  fixture.state.dbFails = true; await assert.rejects(fixture.service.getAdminDashboard(), /db-unavailable/);
});

test('private projects cannot be selected for new inquiries and old snapshots remain intact', async () => {
  const original = privateMemberContact({ projectSnapshot: { title: 'Old title', slug: 'old-slug', category: 'Web' } });
  const fixture = contactRepository([original], { session: memberSession(testUserId), project: { _id: otherUserId, title: 'Hidden', slug: 'hidden', category: 'Web', published: false } });
  await assert.rejects(fixture.service.createContact({ ...editableContactFields, projectId: otherUserId }), fixture.service.InvalidContactProjectError);
  assert.equal(fixture.records.length, 1); assert.equal(fixture.records[0].projectSnapshot.title, 'Old title');
});

test('public project/experience queries exclude explicit private data and retain legacy missing flags', async () => {
  for (const kind of ['Project', 'Experience']) {
    const filters = [];
    const query = filter => { filters.push(filter); const chain = { sort: () => chain, limit: () => chain, exec: async () => null }; return chain; };
    const model = { find: filter => { const chain = query(filter); chain.exec = async () => []; return chain; }, findOne: query };
    const service = load(`lib/${kind === 'Project' ? 'projects' : 'experiences'}.ts`, { '@/lib/require-admin': { requireAdmin: async () => adminSession }, '@/lib/mongodb': { connectDB: async () => {} }, [`@/models/${kind}`]: model, 'next/server': { connection: async () => {} } });
    if (kind === 'Project') { await service.getProjects(); await service.getLatestProjects(); await service.getShowcaseProjects(); await service.getProject('hidden'); }
    else { await service.getExperiences(); await service.getFeaturedExperiences(); await service.getExperience(testUserId); }
    assert.ok(filters.every(filter => filter.published.$ne === false));
    assert.ok(filters.every(filter => matchesContact({ published: undefined, ...filter, published: undefined }, { published: filter.published })));
  }
});

test('growth public timeline excludes anchors linked to private records but admin list retains them', async () => {
  const doc = { _id: testUserId, title: 'Private anchor', date: '2026-01-01', type: 'project', technologies: [], linkedProjectId: 'hidden', description: 'Private', visible: true };
  const chain = value => { const q = { sort: () => q, select: () => q, lean: () => q, exec: async () => value }; return q; };
  const service = load('lib/growth.ts', { '@/lib/require-admin': { requireAdmin: async () => adminSession }, '@/lib/mongodb': { connectDB: async () => {} }, '@/models/GrowthEvent': { find: () => chain([doc]) }, '@/models/Project': { find: filter => { assert.deepEqual(filter, { published: false }); return chain([{ slug: 'hidden' }]); } }, '@/models/Experience': { find: () => chain([]) } });
  assert.deepEqual(await service.getGrowthEvents(), []); assert.equal((await service.getAdminGrowthEvents()).length, 1);
});

test('existing project and experience CRUD retain IDs, references and authored content through published-state changes', async () => {
  for (const kind of ['Project', 'Experience']) {
    let doc;
    const document = input => ({ _id: testUserId, createdAt: new Date(0), updatedAt: new Date(0), techStack: [], technologies: [], features: [], learned: [], images: [], references: [], ...input });
    const q = value => ({ exec: async () => value });
    const model = { init: async () => {}, create: async input => { doc = document(input); return doc; },
      findById: () => q(doc), findByIdAndUpdate: (id, input) => { assert.equal(id, testUserId); doc = { ...doc, ...input }; return q(doc); },
      findByIdAndDelete: id => { assert.equal(id, testUserId); const old = doc; doc = null; return q(old); } };
    const service = load(`lib/${kind === 'Project' ? 'projects' : 'experiences'}.ts`, { '@/lib/require-admin': { requireAdmin: async () => adminSession }, '@/lib/mongodb': { connectDB: async () => {} }, [`@/models/${kind}`]: model });
    const original = { title: 'Original', slug: 'original-slug', category: 'security', summary: 'Summary', overview: 'Authored overview', status: 'completed', featured: false, thumbnail: '/original.png', images: ['/original.png'], references: [{ label: 'Original', url: 'https://example.com' }] };
    const created = await service[`create${kind}`](original); assert.equal(created.databaseId, testUserId); assert.equal(created.published, true);
    await service[`update${kind}`](testUserId, { ...original, published: false });
    assert.equal(doc._id, testUserId); assert.equal(doc.slug, original.slug); assert.equal(doc.overview, original.overview); assert.equal(doc.published, false);
    assert.equal(doc.images[0], '/original.png'); assert.equal(doc.references[0].url, 'https://example.com');
    await service[`delete${kind}`](testUserId); assert.equal(doc, null);
  }
});

test('new admin screens escape untrusted text and include only implemented links and confirmation controls', async () => {
  const React = require('react'), { renderToStaticMarkup } = require('react-dom/server');
  const { default: Shell } = load('components/AdminShell.tsx', { '@/actions/auth': {}, '@/components/FormSubmitButton': ({ children }) => React.createElement('button', { type: 'submit' }, children), 'next/navigation': { usePathname: () => '/admin/users' } });
  const markup = renderToStaticMarkup(React.createElement(Shell, { name: '<script>unsafe</script>' }, 'Body'));
  assert.ok(markup.includes('&lt;script&gt;')); assert.ok(markup.includes('aria-current="page"')); assert.ok(markup.includes('aria-expanded="false"'));
  for (const path of ['/admin/notices', '/admin/users', '/admin/content', '/admin/contacts']) assert.ok(markup.includes(`href="${path}"`));
  for (const path of ['/admin/security-logs', '/admin/devlog']) assert.ok(!markup.includes(`href="${path}"`));
  const { default: Confirm } = load('components/ConfirmSubmitButton.tsx', { 'react-dom': { useFormStatus: () => ({ pending: true }) } });
  const button = renderToStaticMarkup(React.createElement(Confirm, {}, 'Change')); assert.ok(button.includes('disabled=""'));
});

test('saved external links keep existing defaults for legacy content and reject unsafe database URLs', async () => {
  const content = { hero: { titleAccent: 'Original' }, about: { name: 'Original' }, links: { github: 'javascript:unsafe()', blog: 'https://example.com/blog', email: 'public@example.com' } };
  const service = load('lib/portfolio-content.ts', { '@/lib/require-admin': {}, '@/lib/mongodb': { connectDB: async () => {} }, '@/models/SiteContent': { findOne: () => ({ lean: () => ({ exec: async () => content }) }) }, '@/models/PortfolioItem': {} });
  const result = await service.getSiteContent(); assert.notEqual(result.links.github, content.links.github); assert.equal(result.links.blog, content.links.blog); assert.equal(result.about.name, 'Original');
  delete content.links; assert.deepEqual((await service.getSiteContent()).links.github, service.defaultSiteContent.links.github);
});

const validPost = (overrides = {}) => ({ title: 'Real development note', summary: 'Authored summary', body: '## Work\nActual work\n\n```ts\nconst n = 1;\n```', category: '개발', tags: ['TypeScript'], image: '/images/original.png', status: 'draft', ...overrides });
const storedPost = (id, overrides = {}) => ({ _id: testCommentId, publicId: id, slug: id, ...validPost(), authorId: testUserId, createdAt: new Date('2026-10-10'), updatedAt: new Date('2026-10-10'), publishedAt: null, deletedAt: null, ...overrides });

function postRepository(records = [], initial = {}) {
  const state = { allowed: true, guardCalls: 0, queries: [], writes: [], ...initial };
  const match = (record, filter) => Object.entries(filter).every(([key, value]) => {
    const actual = record[key];
    if (key === '$or') return value.some(part => match(record, part));
    if (value instanceof RegExp) return value.test(actual || '');
    if (value && typeof value === 'object') {
      if ('$in' in value) return value.$in.includes(actual);
      throw Error('Unsupported mock operator');
    }
    if (value === null) return actual === null || actual === undefined;
    if (Array.isArray(actual)) return actual.includes(value);
    return actual === value;
  });
  const select = (filter, multiple) => {
    let projection, order, skip = 0, limit = Infinity;
    const chain = { select: v => { projection = v; return chain; }, sort: v => { order = v; return chain; }, skip: v => { skip = v; return chain; }, limit: v => { limit = v; return chain; }, lean: () => chain, exec: async () => {
      if (state.dbFails) throw Error('db-unavailable');
      state.queries.push({ filter, projection, limit, skip });
      let found = records.filter(record => match(record, filter));
      if (order) found = [...found].sort((a, b) => { for (const [key, direction] of Object.entries(order)) { if (a[key] < b[key]) return -direction; if (a[key] > b[key]) return direction; } return 0; });
      found = found.slice(skip, skip + limit).map(record => Object.fromEntries(Object.entries(structuredClone(record)).filter(([key]) => !projection || key === '_id' || projection[key])));
      return multiple ? found : found[0] || null;
    } };
    return chain;
  };
  const model = {
    init: async () => {}, find: (filter = {}) => select(filter, true), findOne: filter => select(filter, false),
    exists: async filter => records.some(record => match(record, filter)) ? { _id: testCommentId } : null,
    countDocuments: async filter => records.filter(record => match(record, filter)).length,
    create: async fields => { if (records.some(record => record.publicId === fields.publicId || record.slug === fields.slug)) throw Object.assign(Error('Duplicate'), { code: 11000 }); const doc = storedPost(fields.publicId, fields); records.push(doc); state.writes.push({ create: structuredClone(fields) }); return doc; },
    updateOne: async (filter, update, options) => {
      const existing = records.find(record => match(record, filter));
      state.writes.push({ filter, update, options });
      if (existing) { Object.assign(existing, structuredClone(update.$set || {})); return { matchedCount: 1, upsertedCount: 0 }; }
      if (options?.upsert) { await model.create(update.$setOnInsert); return { matchedCount: 0, upsertedCount: 1 }; }
      return { matchedCount: 0, upsertedCount: 0 };
    },
  };
  const mocks = { '@/models/Post': model, '@/lib/mongodb': { connectDB: async () => { if (state.dbFails) throw Error('db-unavailable'); } }, '@/lib/require-admin': { requireAdmin: async () => { state.guardCalls++; if (!state.allowed || state.guardCalls === state.revokeAt) throw Error('admin-denied'); return adminSession; } } };
  return { state, records, model, mocks, service: load('lib/posts.ts', mocks) };
}

test('Post schema provides immutable stable identifiers, unique slugs, timestamps and bounded list indexes', () => {
  const Post = load('models/Post.ts').default;
  for (const key of ['publicId', 'slug', 'authorId']) assert.equal(Post.schema.path(key).options.immutable, true);
  for (const key of ['publicId', 'slug']) assert.equal(Post.schema.path(key).options.unique, true);
  assert.equal(Post.schema.options.timestamps, true);
  assert.ok(Post.schema.indexes().some(([fields]) => fields.status === 1 && fields.createdAt === -1));
  const doc = new Post({ publicId: 'test', slug: 'test', ...validPost(), authorId: testUserId });
  assert.equal(doc.deletedAt, null); assert.equal(doc.status, 'draft');
});

test('post field validation rejects operators, wrong types, oversized values, tags, categories, statuses and unsafe image URLs', () => {
  const { parsePostFields, requirePostId } = load('lib/post-validation.ts');
  for (const patch of [{ title: { $ne: '' } }, { title: '' }, { title: 'x'.repeat(161) }, { summary: 'x'.repeat(601) }, { body: [] }, { body: 'x'.repeat(60001) }, { tags: 'tag' }, { tags: [null] }, { tags: ['x'.repeat(41)] }, { tags: Array(21).fill('tag') }, { category: 'unknown' }, { status: 'admin' }, { image: 'javascript:alert(1)' }, { image: '//evil.example/a' }, { image: 'data:image/svg+xml,evil' }]) assert.throws(() => parsePostFields(validPost(patch)), /Invalid/);
  const clean = parsePostFields(validPost({ role: 'admin', authorId: otherUserId, tags: [' TypeScript ', 'TypeScript'] }));
  assert.equal(clean.role, undefined); assert.equal(clean.authorId, undefined); assert.deepEqual(clean.tags, ['TypeScript']);
  for (const id of [{ $ne: '' }, null, '../secret', 'a'.repeat(121), 'https://evil.example']) assert.throws(() => requirePostId(id), /Invalid/);
});

test('blog query validation bounds pages and searches, escapes regex and rejects query objects', () => {
  const { postQuery } = load('lib/post-validation.ts');
  const query = postQuery({ q: 'a.*[x]', page: '2', tag: 'Next.js' });
  assert.equal(query.page, 2); assert.ok(query.regex.test('a.*[x]')); assert.equal(query.regex.test('anything'), false);
  for (const params of [{ q: ['x'] }, { q: { $ne: '' } }, { q: 'x'.repeat(81) }, { category: 'unknown' }, { status: 'draft' }, { tag: 'x'.repeat(41) }, { page: '0' }, { page: '1001' }, { page: '1.5' }]) assert.throws(() => postQuery(params), /Invalid/);
});

test('legacy fallback preserves all four exact IDs, titles, dates, original structured text and tags without DB writes', async () => {
  const source = load('data/devlogs.ts').devLogs, fixture = postRepository();
  const result = await fixture.service.getPublicPosts(); assert.equal(result.total, 4);
  for (const original of source) {
    const post = await fixture.service.getPublicPost(original.id);
    assert.equal(post.id, original.id); assert.equal(post.slug, original.id); assert.equal(post.title, original.title); assert.equal(post.createdAt, original.createdAt);
    assert.deepEqual(post.content, original.content); assert.deepEqual(post.tags, original.tags);
  }
  assert.equal(fixture.state.writes.length, 0);
});

test('admin creates drafts, publishes, edits and deletes using trusted author and immutable public identity', async () => {
  const fixture = postRepository();
  const id = await fixture.service.createPost('actual-new-post', validPost({ authorId: otherUserId, ownerId: otherUserId, role: 'user', publicId: 'forged' }));
  assert.equal(id, 'actual-new-post'); assert.equal(fixture.records[0].authorId, testUserId); assert.equal(fixture.records[0].ownerId, undefined);
  assert.equal(await fixture.service.getPublicPost(id), null);
  await fixture.service.setPostStatus(id, 'published');
  const publishedAt = fixture.records[0].publishedAt; assert.ok(publishedAt instanceof Date); assert.ok(await fixture.service.getPublicPost(id));
  await fixture.service.updatePost(id, validPost({ title: 'Edited', status: 'published', slug: 'forged', authorId: otherUserId }));
  assert.equal(fixture.records[0].slug, id); assert.equal(fixture.records[0].title, 'Edited'); assert.equal(fixture.records[0].authorId, testUserId); assert.deepEqual(fixture.records[0].publishedAt, publishedAt);
  await fixture.service.deletePost(id); assert.ok(fixture.records[0].deletedAt); assert.equal(await fixture.service.getPublicPost(id), null); assert.equal(await fixture.service.getAdminPost(id), null);
});

test('draft and deletion shadows permanently suppress static fallback in details, lists and searches', async () => {
  const legacy = load('lib/post-legacy.ts').legacyPosts[0];
  for (const patch of [{ status: 'draft' }, { status: 'published', deletedAt: new Date(0) }]) {
    const fixture = postRepository([storedPost(legacy.id, { ...patch, title: 'PRIVATE TITLE', body: 'PRIVATE BODY' })]);
    assert.equal(await fixture.service.getPublicPost(legacy.id), null);
    const result = await fixture.service.getPublicPosts(); assert.equal(result.items.some(post => post.id === legacy.id), false);
    for (const q of [legacy.title, 'PRIVATE TITLE', 'PRIVATE BODY']) assert.equal((await fixture.service.getPublicPosts({ q })).total, 0);
    assert.ok(fixture.state.queries.some(query => query.filter.publicId?.$in && Object.keys(query.projection).length === 1));
  }
  const fixture = postRepository(); await fixture.service.deletePost(legacy.id);
  assert.equal(await fixture.service.getPublicPost(legacy.id), null); assert.equal((await fixture.service.getPublicPosts()).total, 3);
  await assert.rejects(fixture.service.setPostStatus(legacy.id, 'published'), fixture.service.PostNotFoundError);
});

test('DB outages never revive fallback posts or return fake successful lists', async () => {
  const fixture = postRepository([], { dbFails: true });
  await assert.rejects(fixture.service.getPublicPosts(), /db-unavailable/);
  await assert.rejects(fixture.service.getPublicPost('mongodb-atlas-connection'), /db-unavailable/);
});

test('public blog queries include published/deletion conditions and omit bodies and author identities from list DTOs', async () => {
  const fixture = postRepository([storedPost('private-post', { title: 'Secret unique title', body: 'Secret unique body' }), storedPost('public-post', { status: 'published', title: 'Public', body: 'Searchable exact body', tags: ['Next.js'] })]);
  const result = await fixture.service.getPublicPosts({ q: 'Searchable exact body', tag: 'Next.js', category: '개발' });
  assert.equal(result.total, 1); assert.equal(result.items[0].id, 'public-post'); assert.equal(result.items[0].body, ''); assert.equal(result.items[0].authorId, undefined);
  const query = fixture.state.queries.find(query => query.filter.status === 'published'); assert.equal(query.filter.deletedAt, null); assert.equal(query.projection.body, undefined); assert.equal(query.projection.authorId, undefined);
  assert.equal((await fixture.service.getPublicPosts({ q: 'Secret unique' })).total, 0);
});

test('mixed static/DB pagination remains complete, newest-first, duplicate-free and bounded', async () => {
  const records = Array.from({ length: 39 }, (_, n) => storedPost(`db-${String(n).padStart(2, '0')}`, { status: 'published', createdAt: new Date(`2026-${n % 2 ? '09' : '10'}-${String(n % 25 + 1).padStart(2, '0')}`) }));
  const fixture = postRepository(records), pages = [];
  for (let page = 1; page <= 4; page++) pages.push(...(await fixture.service.getPublicPosts({ page: String(page) })).items);
  assert.equal(pages.length, 43); assert.equal(new Set(pages.map(post => post.id)).size, 43);
  assert.deepEqual(pages.map(post => new Date(post.createdAt).getTime()), pages.map(post => new Date(post.createdAt).getTime()).sort((a, b) => b - a));
  assert.ok(fixture.state.queries.filter(query => query.filter.status === 'published').every(query => query.limit <= 16));
  const filtered = await fixture.service.getAdminPosts({ status: 'draft' }); assert.equal(filtered.total, 0);
});

test('duplicate and reserved slugs cannot create or overwrite any existing record, including concurrent creates', async () => {
  const fixture = postRepository();
  await assert.rejects(fixture.service.createPost('mongodb-atlas-connection', validPost()), fixture.service.PostConflictError);
  const results = await Promise.allSettled([fixture.service.createPost('race-post', validPost()), fixture.service.createPost('race-post', validPost())]);
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1); assert.equal(results.filter(result => result.status === 'rejected')[0].reason instanceof fixture.service.PostConflictError, true);
  assert.equal(fixture.records.length, 1);
});

test('post services and Actions reject anonymous/member callers before any DB mutation', async () => {
  for (const account of ['anonymous', 'member']) {
    const fixture = postRepository([], { allowed: false });
    for (const operation of [() => fixture.service.createPost('blocked', validPost()), () => fixture.service.updatePost('blocked', validPost()), () => fixture.service.deletePost('blocked'), () => fixture.service.setPostStatus('blocked', 'published'), () => fixture.service.getAdminPosts(), () => fixture.service.getAdminPost('blocked')]) await assert.rejects(operation(), /admin-denied/, account);
    const actions = load('actions/posts.ts', { ...fixture.mocks, '@/lib/posts': fixture.service });
    for (const action of Object.values(actions)) await assert.rejects(action(new FormData()), /admin-denied/);
    assert.equal(fixture.state.writes.length, 0);
  }
});

test('revoked administrator is rechecked before post create, edit, status change and deletion', async () => {
  for (const operation of [f => f.createPost('blocked', validPost()), f => f.updatePost('existing', validPost()), f => f.setPostStatus('existing', 'published'), f => f.deletePost('existing')]) {
    const fixture = postRepository([storedPost('existing')], { revokeAt: 2 });
    await assert.rejects(operation(fixture.service), /admin-denied/); assert.equal(fixture.state.writes.length, 0);
  }
});

test('invalid public identifiers return no data before queries and status changes do not rewrite article bodies', async () => {
  const fixture = postRepository([storedPost('existing')]);
  for (const id of [{ $ne: '' }, '../secret', null]) assert.equal(await fixture.service.getPublicPost(id), null);
  assert.equal(fixture.state.queries.length, 0);
  await fixture.service.setPostStatus('existing', 'published');
  const write = fixture.state.writes.at(-1); assert.deepEqual(Object.keys(write.update.$set).sort(), ['publishedAt', 'status']); assert.equal(fixture.records[0].body, validPost().body);
});

test('explicit legacy import is idempotent, preserves edits/drafts/deletions and original dates, and tolerates duplicate races', async () => {
  const { importLegacyPosts } = load('lib/post-import.ts'), source = load('data/devlogs.ts').devLogs;
  const fixture = postRepository();
  assert.equal((await importLegacyPosts(fixture.model, testUserId)).inserted, 4);
  assert.equal((await importLegacyPosts(fixture.model, testUserId)).inserted, 0);
  const doc = fixture.records[0]; doc.title = 'Authored edit'; doc.status = 'draft'; doc.deletedAt = new Date(0);
  const snapshot = structuredClone(fixture.records); await importLegacyPosts(fixture.model, testUserId); assert.deepEqual(fixture.records, snapshot);
  for (const original of source) assert.equal(fixture.records.find(post => post.publicId === original.id).createdAt.toISOString().slice(0, 10), original.createdAt);
  assert.ok(fixture.state.writes.filter(write => write.update).every(write => write.options.timestamps === false && Object.keys(write.update).join() === '$setOnInsert'));
  await assert.rejects(importLegacyPosts(fixture.model, 'invalid'), /Invalid/);
  const raced = await importLegacyPosts({ updateOne: async () => { throw Object.assign(Error('race'), { code: 11000 }); } }, testUserId); assert.equal(raced.inserted, 0);
});

test('import CLI without explicit apply flag does not load environments or connect to any database', () => {
  const vm = require('node:vm'), output = [];
  const filename = path.resolve(__dirname, 'import-devlogs.cjs');
  vm.runInNewContext(fs.readFileSync(filename, 'utf8'), {
    require: name => { if (!['node:fs', 'node:path', 'node:module'].includes(name)) throw Error('DB/import dependency must not load'); return require(name); },
    process: { argv: [process.execPath, filename], loadEnvFile: () => { throw Error('Environment must not load'); } },
    console: { log: message => output.push(message) },
  });
  assert.equal(output.length, 1); assert.ok(output[0].startsWith('No changes.'));
});

test('post renderer supports fenced code, headings and lists while escaping HTML, unsafe links and image syntax', () => {
  const React = require('react'), { renderToStaticMarkup } = require('react-dom/server');
  const { default: Body } = load('components/PostBody.tsx');
  const html = renderToStaticMarkup(React.createElement(Body, { body: '## Title\n1. First\n2. Second\n\n```html\n<script>alert(1)</script>\n```\n\n<img src=x onerror=alert(1)>\n[bad](javascript:alert(1))\n![bad](data:image/svg+xml,evil)' }));
  assert.ok(html.includes('<pre')); assert.ok(html.includes('<code')); assert.ok(html.includes('<ol')); assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(!html.includes('<script>')); assert.ok(!html.includes('<img')); assert.ok(!html.includes('<a '));
});

test('draft/missing/deleted blog metadata and details consistently throw 404 through public-only access', async () => {
  const fixture = postRepository([storedPost('private-post', { title: 'PRIVATE TITLE', body: 'PRIVATE BODY' }), storedPost('deleted-post', { status: 'published', deletedAt: new Date(0) })]);
  const page = load('components/ArchivedDevLogDetailPage.tsx', { '@/lib/posts': fixture.service, '@/lib/bookmarks': {}, '@/components/DevLogCard': {}, '@/components/PostBody': {}, 'next/navigation': { notFound: () => { throw Error('404'); } } });
  assert.equal(page.dynamic, 'force-dynamic');
  for (const id of ['private-post', 'deleted-post', 'not-existing']) {
    await assert.rejects(page.generateMetadata({ params: Promise.resolve({ id }) }), /404/);
    await assert.rejects(page.default({ params: Promise.resolve({ id }) }), /404/);
  }
});

test('post Actions ignore forged authors and refresh public detail/list, home, dashboard and admin routes', async () => {
  const fixture = postRepository(), paths = [];
  const actions = load('actions/posts.ts', { ...fixture.mocks, '@/lib/posts': fixture.service, 'next/cache': { revalidatePath: path => paths.push(path) }, 'next/navigation': { redirect: path => { throw Error(path); } } });
  const form = new FormData(); for (const [key, value] of Object.entries({ ...validPost({ tags: 'TypeScript' }), slug: 'action-post', authorId: otherUserId, role: 'admin' })) form.set(key, value);
  await assert.rejects(actions.createPostAction(form), /saved=1/); assert.equal(fixture.records[0].authorId, testUserId);
  for (const path of ['/devlog', '/devlog/action-post', '/admin/posts', '/admin', '/']) assert.ok(paths.includes(path));
  form.set('id', 'action-post'); form.set('status', 'published'); await assert.rejects(actions.changePostStatusAction(form), /saved=1/);
  await assert.rejects(actions.updatePostAction(form), /saved=1/); await assert.rejects(actions.deletePostAction(form), /saved=1/);
  assert.equal(await fixture.service.getPublicPost('action-post'), null);
});

function guestbookRecord(overrides = {}) {
  return { _id: testCommentId, authorId: `member:${testUserId}`, authorName: 'Actual member', body: 'A genuine visit', status: 'visible', reply: '', hasReply: false, createdAt: new Date(0), updatedAt: new Date(0), ...overrides };
}
function guestbookRepository(records = [], initial = {}) {
  const state = { session: memberSession(testUserId), active: true, adminActive: true, queries: [], profiles: [], writes: [], adminCalls: 0, ...initial };
  const available = () => state.session && (state.session.user.role === 'admin' ? state.adminActive : state.active);
  const requireUser = async () => { if (!available()) throw Error('user-denied'); return state.session; };
  const requireAdmin = async () => { state.adminCalls++; if (!available() || state.session.user.role !== 'admin' || state.revokeAt === state.adminCalls) throw Error('admin-denied'); return state.session; };
  const find = filter => {
    let projection, order, skip = 0, limit = Infinity;
    const chain = { select: v => { projection = v; return chain; }, sort: v => { order = v; return chain; }, skip: v => { skip = v; return chain; }, limit: v => { limit = v; return chain; }, lean: () => chain, exec: async () => {
      state.queries.push({ filter, projection, skip, limit });
      let found = records.filter(record => matchesContact(record, filter));
      if (order) found = [...found].sort((a, b) => { for (const [key, direction] of Object.entries(order)) { if (a[key] < b[key]) return -direction; if (a[key] > b[key]) return direction; } return 0; });
      return found.slice(skip, skip + limit).map(record => Object.fromEntries(Object.entries(structuredClone(record)).filter(([key]) => !projection || key === '_id' || projection[key])));
    } };
    return chain;
  };
  const model = {
    find, countDocuments: async filter => records.filter(record => matchesContact(record, filter)).length,
    create: async fields => { state.writes.push({ create: fields }); const record = guestbookRecord({ ...fields, _id: String(records.length + 1).padStart(24, '0') }); records.push(record); return record; },
    updateOne: async (filter, update) => { const record = records.find(record => matchesContact(record, filter)); if (!record) return { matchedCount: 0 }; state.writes.push({ filter, update }); Object.assign(record, structuredClone(update.$set || {})); for (const key of Object.keys(update.$unset || {})) delete record[key]; return { matchedCount: 1 }; },
    deleteOne: async filter => { const index = records.findIndex(record => matchesContact(record, filter)); if (index < 0) return { deletedCount: 0 }; state.writes.push({ filter, delete: true }); records.splice(index, 1); return { deletedCount: 1 }; },
  };
  const profile = type => ({ findOne: filter => ({ select: projection => ({ lean: () => ({ exec: async () => { state.profiles.push({ type, filter, projection }); return available() && !state.profileDeleted ? { name: type === 'member' ? 'DB Member Name' : 'DB Admin Name' } : null; } }) }) }) });
  const mocks = { '@/lib/mongodb': { connectDB: async () => { if (state.dbFails) throw Error('db-unavailable'); } }, '@/lib/require-user': { requireUser, getVerifiedUser: async () => available() ? state.session : null }, '@/lib/require-admin': { requireAdmin }, '@/models/User': profile('member'), '@/models/AdminUser': profile('admin'), '@/models/GuestbookEntry': model };
  return { state, records, mocks, model, service: load('lib/guestbook.ts', mocks) };
}

test('guestbook schema isolates account identity and timestamps, declares sorting/ownership indexes, and stores no account secrets', () => {
  const Model = load('models/GuestbookEntry.ts').default;
  for (const key of ['authorId', 'authorName']) assert.equal(Model.schema.path(key).options.immutable, true);
  for (const key of ['email', 'passwordHash', 'session', 'token']) assert.equal(Model.schema.path(key), undefined);
  assert.equal(Model.schema.options.timestamps, true);
  assert.ok(Model.schema.indexes().some(([keys]) => keys.authorId === 1 && keys.createdAt === -1));
  assert.ok(Model.schema.indexes().some(([keys]) => keys.status === 1 && keys.createdAt === -1));
  const entry = new Model({ authorId: `member:${testUserId}`, authorName: 'Name', body: 'Visit' });
  assert.equal(entry.status, 'visible'); assert.equal(entry.reply, ''); assert.equal(entry.hasReply, false);
});

test('guestbook validation rejects non-text, whitespace, oversized text, malformed ObjectIds and unsafe query inputs', () => {
  const validation = load('lib/guestbook-validation.ts');
  assert.equal(validation.guestbookText(' \nVisit\n '), 'Visit');
  for (const value of ['', '  \n', {}, ['text'], null, 'x'.repeat(501)]) assert.throws(() => validation.guestbookText(value), /Invalid/);
  for (const id of [{ $ne: '' }, null, 'invalid', `member:${testUserId}`]) assert.throws(() => validation.guestbookId(id), /Invalid/);
  assert.equal(validation.guestbookId(testUserId), testUserId);
  for (const params of [{ q: { $ne: '' } }, { q: ['test'] }, { q: 'x'.repeat(81) }, { page: '0' }, { page: '1001' }, { page: '1.5' }, { status: 'draft' }, { reply: 'maybe' }]) assert.throws(() => validation.guestbookQuery(params, true), /Invalid/);
  for (const params of [{ status: 'hidden' }, { reply: 'yes' }, { q: 'test' }]) assert.throws(() => validation.guestbookQuery(params), /Invalid/);
});

test('guestbook creation uses current DB display name and canonical member/admin identity instead of stale JWT or submitted fields', async () => {
  for (const session of [memberSession(testUserId), adminSession]) {
    const fixture = guestbookRepository([], { session });
    await fixture.service.createGuestbookEntry('  <b>Visit</b>\nThanks!  ');
    const doc = fixture.records[0]; assert.equal(doc.authorId, session.user.id);
    assert.equal(doc.authorName, session.user.role === 'admin' ? 'DB Admin Name' : 'DB Member Name');
    assert.equal(doc.body, '<b>Visit</b>\nThanks!'); assert.equal(doc.status, 'visible'); assert.equal(doc.hasReply, false);
    assert.deepEqual(fixture.state.profiles[0].projection, { name: 1 });
    assert.equal(fixture.state.profiles[0].filter._id, testUserId);
    if (session.user.role === 'user') assert.equal(fixture.state.profiles[0].filter.active, true);
    for (const key of ['email', 'passwordHash', 'role']) assert.equal(doc[key], undefined);
  }
});

test('anonymous, deleted and inactive accounts cannot create or mutate guestbook entries with stale sessions', async () => {
  for (const initial of [{ session: null }, { active: false }, { profileDeleted: true }]) {
    const fixture = guestbookRepository([guestbookRecord()], initial);
    for (const operation of [f => f.createGuestbookEntry('Visit'), f => f.updateOwnGuestbook(testCommentId, 'Changed'), f => f.deleteOwnGuestbook(testCommentId)]) await assert.rejects(operation(fixture.service), /denied|unavailable/);
    assert.equal(fixture.state.writes.length, 0);
  }
});

test('own guestbook edits change only body, preserve moderation/reply fields and use owner conditions for edit/delete', async () => {
  const original = guestbookRecord({ status: 'hidden', reply: 'Admin answer', hasReply: true, replyCreatedAt: new Date(0), replyUpdatedAt: new Date(0) });
  const fixture = guestbookRepository([original]);
  await fixture.service.updateOwnGuestbook(testCommentId, 'My updated text');
  assert.equal(original.body, 'My updated text'); assert.ok(original.bodyEditedAt instanceof Date);
  assert.equal(original.status, 'hidden'); assert.equal(original.reply, 'Admin answer'); assert.equal(original.hasReply, true);
  const write = fixture.state.writes[0]; assert.deepEqual(write.filter, { _id: testCommentId, authorId: `member:${testUserId}` }); assert.deepEqual(Object.keys(write.update.$set).sort(), ['body', 'bodyEditedAt']);
  await fixture.service.deleteOwnGuestbook(testCommentId); assert.equal(fixture.records.length, 0); assert.deepEqual(fixture.state.writes[1].filter, write.filter);
});

test('foreign member and administrator cannot rewrite other authors, and admin/member IDs cannot collide', async () => {
  for (const session of [memberSession(otherUserId), adminSession]) {
    const fixture = guestbookRepository([guestbookRecord()], { session });
    await assert.rejects(fixture.service.updateOwnGuestbook(testCommentId, 'Hijack'), fixture.service.GuestbookNotFoundError);
    await assert.rejects(fixture.service.deleteOwnGuestbook(testCommentId), fixture.service.GuestbookNotFoundError);
    assert.equal(fixture.records[0].body, 'A genuine visit'); assert.equal(fixture.state.writes.length, 0);
  }
  const fixture = guestbookRepository([guestbookRecord({ authorId: testUserId })]);
  await assert.rejects(fixture.service.updateOwnGuestbook(testCommentId, 'Collision'), fixture.service.GuestbookNotFoundError);
});

test('public guestbook filters hidden rows in DB, returns bounded pages and DTOs without author IDs or private account fields', async () => {
  const fixture = guestbookRepository(Array.from({ length: 24 }, (_, n) => guestbookRecord({ _id: String(n).padStart(24, '0'), status: n % 2 ? 'visible' : 'hidden', body: n % 2 ? 'Public' : 'HIDDEN SECRET', email: 'SECRET EMAIL', passwordHash: 'SECRET HASH' })));
  const first = await fixture.service.getPublicGuestbook(), second = await fixture.service.getPublicGuestbook({ page: '2' });
  assert.equal(first.total, 12); assert.equal(first.items.length, 10); assert.equal(second.items.length, 2); assert.ok(first.items[0].canManage);
  assert.ok(fixture.state.queries.every(query => query.filter.status === 'visible' && query.limit === 10));
  const json = JSON.stringify(first); for (const secret of ['HIDDEN SECRET', 'SECRET EMAIL', 'SECRET HASH', 'authorId']) assert.ok(!json.includes(secret));
  assert.equal(first.items[0].status, undefined);
});

test('presentation guestbook stays in normal pagination, is labelled, and never grants an owner edit control', async () => {
  const actual = guestbookRecord();
  const example = guestbookRecord({ _id: otherUserId, isExample: true, authorName: 'Presentation visitor' });
  const fixture = guestbookRepository([actual, example]);
  const result = await fixture.service.getPublicGuestbook();
  assert.equal(result.total, 2);
  assert.equal(result.items.find(item => item.id === testCommentId).isExample, false);
  const item = result.items.find(item => item.id === otherUserId);
  assert.equal(item.isExample, true); assert.equal(item.canManage, false);
  const React = require('react'), { renderToStaticMarkup } = require('react-dom/server');
  const { default: Card } = load('components/GuestbookEntryCard.tsx', { '@/actions/guestbook': {} });
  const html = renderToStaticMarkup(React.createElement(Card, { entry: item, editable: true }));
  assert.ok(html.includes('발표용')); assert.ok(!html.includes('내 글 수정'));
  fixture.state.session = adminSession;
  await fixture.service.setGuestbookVisibility(otherUserId, 'hidden');
  assert.equal((await fixture.service.getPublicGuestbook()).total, 1);
  assert.equal(actual.body, 'A genuine visit');
});

test('showcase prioritizes the current portfolio, deduplicates it and never revives a private portfolio', async () => {
  const source = load('data/projects.ts').projects;
  const doc = (slug, n) => ({ ...source.find(item => item.id === slug), _id: String(n).padStart(24, '0'), slug, createdAt: new Date(0), updatedAt: new Date(0) });
  const portfolio = doc('portfolio', 1), repo = doc('repotutor', 2), travel = doc('travelguard', 3);
  let visible = true;
  const service = load('lib/projects.ts', {
    '@/lib/mongodb': { connectDB: async () => {} }, 'next/server': { connection: async () => {} },
    '@/lib/require-admin': { requireAdmin: async () => adminSession },
    '@/models/Project': {
      findOne: filter => { assert.equal(filter.published.$ne, false); return { exec: async () => visible ? portfolio : null }; },
      find: filter => { assert.equal(filter.published.$ne, false); const chain = { sort: () => chain, limit: () => chain, exec: async () => visible ? [repo, portfolio, travel] : [repo, travel] }; return chain; },
    },
  });
  const result = await service.getShowcaseProjects();
  assert.deepEqual(result.map(item => item.id), ['portfolio', 'repotutor', 'travelguard']);
  visible = false;
  assert.equal((await service.getShowcaseProjects()).some(item => item.id === 'portfolio'), false);
});

test('own guestbook list derives ownership from verified session, includes hidden state and cannot accept a different owner', async () => {
  const fixture = guestbookRepository([guestbookRecord({ status: 'hidden' }), guestbookRecord({ _id: otherUserId, authorId: `member:${otherUserId}` })]);
  const result = await fixture.service.getOwnGuestbook({ ownerId: `member:${otherUserId}`, authorId: `member:${otherUserId}` });
  assert.equal(result.total, 1); assert.equal(result.items[0].status, 'hidden'); assert.equal(result.items[0].canManage, true);
  assert.deepEqual(fixture.state.queries[0].filter, { authorId: `member:${testUserId}` });
  fixture.state.session = memberSession(otherUserId); assert.equal((await fixture.service.getOwnGuestbook()).items[0].id, otherUserId);
  fixture.state.active = false; await assert.rejects(fixture.service.getOwnGuestbook(), /denied/);
});

test('administrator can hide, restore and delete entries while public lists reflect moderation and original text is untouched', async () => {
  const original = guestbookRecord(), fixture = guestbookRepository([original], { session: adminSession });
  await fixture.service.setGuestbookVisibility(testCommentId, 'hidden'); assert.equal((await fixture.service.getPublicGuestbook()).total, 0);
  assert.equal(original.body, 'A genuine visit'); assert.deepEqual(fixture.state.writes[0].update, { $set: { status: 'hidden' } });
  await fixture.service.setGuestbookVisibility(testCommentId, 'visible'); assert.equal((await fixture.service.getPublicGuestbook()).total, 1);
  await fixture.service.deleteAdminGuestbook(testCommentId); assert.equal(fixture.records.length, 0);
});

test('admin guestbook searches use literal regex and combine visibility/reply filters without sharing private responses', async () => {
  const fixture = guestbookRepository([guestbookRecord({ authorName: 'a.*[x]', status: 'hidden', hasReply: true, reply: 'Answer' }), guestbookRecord({ _id: otherUserId, authorName: 'anything', body: 'aXYZ' })], { session: adminSession });
  const result = await fixture.service.getAdminGuestbook({ q: 'a.*[x]', status: 'hidden', reply: 'yes' });
  assert.equal(result.total, 1); assert.equal(result.items[0].status, 'hidden');
  assert.equal(fixture.state.queries[0].filter.$or[0].authorName.test('anything'), false);
  fixture.state.session = memberSession(otherUserId); await assert.rejects(fixture.service.getAdminGuestbook(), /admin-denied/);
  assert.equal((await fixture.service.getPublicGuestbook()).items.some(entry => entry.status === 'hidden'), false);
});

test('admin replies support create/edit/delete, retain first timestamp and never mark visitor text as edited', async () => {
  const original = guestbookRecord(), fixture = guestbookRepository([original], { session: adminSession });
  await fixture.service.saveGuestbookReply(testCommentId, '  First reply  '); const first = original.replyCreatedAt;
  assert.equal(original.reply, 'First reply'); assert.equal(original.hasReply, true); assert.ok(first instanceof Date); assert.equal(original.bodyEditedAt, undefined);
  await fixture.service.saveGuestbookReply(testCommentId, '<script>Changed</script>'); assert.deepEqual(original.replyCreatedAt, first); assert.equal(original.reply, '<script>Changed</script>');
  await fixture.service.deleteGuestbookReply(testCommentId); assert.equal(original.reply, ''); assert.equal(original.hasReply, false); assert.equal(original.replyCreatedAt, undefined); assert.equal(original.replyUpdatedAt, undefined);
  assert.equal(original.body, 'A genuine visit');
});

test('reply creation uses a conditional atomic first-write update so concurrent replies do not reset creation time', async () => {
  const fixture = guestbookRepository([guestbookRecord()], { session: adminSession });
  await Promise.all([fixture.service.saveGuestbookReply(testCommentId, 'First'), fixture.service.saveGuestbookReply(testCommentId, 'Second')]);
  const writes = fixture.state.writes;
  assert.equal(writes.filter(write => write.filter.hasReply === false).length, 1);
  assert.equal(writes.filter(write => write.filter.hasReply === true).length, 1);
  assert.equal(writes[1].update.$set.replyCreatedAt, undefined); assert.equal(fixture.records[0].hasReply, true);
});

test('members, anonymous callers and revoked admins cannot invoke moderation/reply services or admin Actions', async () => {
  for (const initial of [{ session: memberSession(testUserId) }, { session: null }, { session: adminSession, adminActive: false }]) {
    const fixture = guestbookRepository([guestbookRecord()], initial);
    for (const operation of [f => f.getAdminGuestbook(), f => f.setGuestbookVisibility(testCommentId, 'hidden'), f => f.deleteAdminGuestbook(testCommentId), f => f.saveGuestbookReply(testCommentId, 'Forged'), f => f.deleteGuestbookReply(testCommentId)]) await assert.rejects(operation(fixture.service), /admin-denied/);
    const actions = load('actions/guestbook.ts', { ...fixture.mocks, '@/lib/guestbook': fixture.service, '@/lib/request-rate-limit': {} });
    for (const name of ['changeGuestbookVisibilityAction', 'deleteAdminGuestbookAction', 'saveGuestbookReplyAction', 'deleteGuestbookReplyAction']) await assert.rejects(actions[name](new FormData()), /admin-denied/);
    assert.equal(fixture.state.writes.length, 0);
  }
});

test('admin operations reverify current DB privileges immediately before any guestbook mutation', async () => {
  for (const operation of [f => f.setGuestbookVisibility(testCommentId, 'hidden'), f => f.deleteAdminGuestbook(testCommentId), f => f.saveGuestbookReply(testCommentId, 'Reply'), f => f.deleteGuestbookReply(testCommentId)]) {
    const fixture = guestbookRepository([guestbookRecord()], { session: adminSession, revokeAt: 2 });
    await assert.rejects(operation(fixture.service), /admin-denied/); assert.equal(fixture.state.writes.length, 0);
  }
});

test('guestbook Actions ignore forged authors, role, visibility and replies; normal writes invalidate public/admin/dashboard', async () => {
  const fixture = guestbookRepository(), paths = [], rates = [];
  const actions = load('actions/guestbook.ts', { ...fixture.mocks, '@/lib/guestbook': fixture.service, '@/lib/request-rate-limit': { consumeGuestbookOperation: async (operation, id) => { rates.push({ operation, id }); return true; } }, 'next/headers': { headers: async () => new Headers() }, 'next/cache': { revalidatePath: path => paths.push(path) }, 'next/navigation': { redirect: path => { throw Error(path); } } });
  const data = new FormData(); for (const [key, value] of Object.entries({ body: 'Visit', authorId: otherUserId, ownerId: otherUserId, role: 'admin', authorName: 'Forged Name', status: 'hidden', reply: 'Forged answer' })) data.set(key, value);
  await assert.rejects(actions.createGuestbookAction(data), /saved=1/);
  const entry = fixture.records[0]; assert.equal(entry.authorId, `member:${testUserId}`); assert.equal(entry.authorName, 'DB Member Name'); assert.equal(entry.status, 'visible'); assert.equal(entry.reply, '');
  data.set('id', entry._id); data.set('body', 'Edited'); await assert.rejects(actions.updateGuestbookAction(data), /saved=1/); assert.equal(entry.reply, ''); assert.equal(entry.status, 'visible');
  await assert.rejects(actions.deleteGuestbookAction(data), /saved=1/); assert.equal(fixture.records.length, 0);
  assert.deepEqual(rates.map(row => row.operation), ['create', 'update', 'delete']); assert.ok(rates.every(row => row.id === `member:${testUserId}`));
  for (const path of ['/guestbook', '/admin/guestbook', '/admin']) assert.ok(paths.includes(path));
});

test('foreign direct user Actions fail safely and rate-limited requests never reach mutation services', async () => {
  const fixture = guestbookRepository([guestbookRecord()], { session: memberSession(otherUserId) }); let allowed = true;
  const actions = load('actions/guestbook.ts', { ...fixture.mocks, '@/lib/guestbook': fixture.service, '@/lib/request-rate-limit': { consumeGuestbookOperation: async () => allowed }, 'next/headers': { headers: async () => new Headers() }, 'next/navigation': { redirect: path => { throw Error(path); } } });
  const data = new FormData(); data.set('id', testCommentId); data.set('body', 'Hijack');
  await assert.rejects(actions.updateGuestbookAction(data), /error=invalid/); await assert.rejects(actions.deleteGuestbookAction(data), /error=invalid/); assert.equal(fixture.state.writes.length, 0);
  allowed = false;
  for (const name of ['createGuestbookAction', 'updateGuestbookAction', 'deleteGuestbookAction']) await assert.rejects(actions[name](data), /error=rate/);
  assert.equal(fixture.state.writes.length, 0);
  fixture.state.session = null; await assert.rejects(actions.createGuestbookAction(data), /user-denied/);
});

test('guestbook limiter preserves existing Mongo fixed windows, checks account plus trusted-IP budgets and fails closed', async () => {
  const calls = []; let allowed = true;
  const limiter = load('lib/request-rate-limit.ts', { '@/lib/server-env': testEnv, '@/lib/contacts': { consumeContactRateLimit: async (key, max) => { calls.push({ key, max }); return allowed; } } });
  for (const operation of ['create', 'update', 'delete']) assert.equal(await limiter.consumeGuestbookOperation(operation, `member:${testUserId}`, new Headers()), true);
  assert.deepEqual(calls.map(call => call.max), [5, 15, 20, 40, 10, 20]); assert.ok(calls.every(call => !call.key.includes(testUserId)));
  const addressKey = calls[1].key; await limiter.consumeGuestbookOperation('create', `member:${otherUserId}`, new Headers()); assert.equal(calls.at(-1).key, addressKey); assert.notEqual(calls.at(-2).key, calls[0].key);
  allowed = false; assert.equal(await limiter.consumeGuestbookOperation('create', `member:${testUserId}`, new Headers()), false);
  const broken = load('lib/request-rate-limit.ts', { '@/lib/server-env': testEnv, '@/lib/contacts': { consumeContactRateLimit: async () => { throw Error('offline'); } } });
  assert.equal(await broken.consumeGuestbookOperation('create', `member:${testUserId}`, new Headers()), false);
  assert.equal(load('lib/rate-limit-policy.ts').rateLimitPolicy.windowMilliseconds, 15 * 60 * 1000);
});

test('guestbook text and replies render as escaped text and only own entries show edit/delete controls', () => {
  const React = require('react'), { renderToStaticMarkup } = require('react-dom/server');
  const Card = load('components/GuestbookEntryCard.tsx', { '@/actions/guestbook': {}, '@/components/FormSubmitButton': ({ children }) => React.createElement('button', {}, children), '@/components/ConfirmSubmitButton': ({ children }) => React.createElement('button', {}, children) }).default;
  const entry = { id: testCommentId, authorName: '<img src=x>', body: '<script>alert(1)</script>\nNext line', reply: '<img src=x onerror=alert(1)>', createdAt: new Date(0).toISOString(), updatedAt: new Date(0).toISOString(), canManage: true };
  const own = renderToStaticMarkup(React.createElement(Card, { entry, editable: true }));
  assert.ok(own.includes('&lt;script&gt;')); assert.ok(own.includes('&lt;img')); assert.ok(!own.includes('<script>')); assert.ok(!own.includes('<img')); assert.ok(own.includes('whitespace-pre-wrap')); assert.ok(own.includes('name="body"')); assert.ok(own.includes('name="id"'));
  const foreign = renderToStaticMarkup(React.createElement(Card, { entry: { ...entry, canManage: false }, editable: true })); assert.ok(!foreign.includes('name="body"')); assert.ok(!foreign.includes('name="id"'));
});

test('guestbook DB failures propagate instead of returning fake counts and private owner data is recomputed per request', async () => {
  const fixture = guestbookRepository([], { dbFails: true });
  await assert.rejects(fixture.service.getPublicGuestbook(), /db-unavailable/);
  fixture.state.session = adminSession; await assert.rejects(fixture.service.getAdminGuestbook(), /db-unavailable/);
});

function bookmarkRepository(initial = {}) {
  const state = { session: memberSession(testUserId), active: true, cookie: [], records: [], writes: [], queries: [], unavailable: [], ...initial };
  const verified = async () => state.active ? state.session : null;
  const requireUser = async () => { const session = await verified(); if (!session) throw Error('user-denied'); return session; };
  const model = {
    init: async () => { if (state.dbFails) throw Error('db-failed'); },
    updateOne: async (filter, update) => { if (state.failIds?.includes(filter.contentId)) throw Error('write-failed'); if (!state.records.some(record => matchesContact(record, filter))) { const record = { ...update.$setOnInsert, createdAt: new Date(0) }; state.records.push(record); state.writes.push(record); } return { matchedCount: 1 }; },
    deleteOne: async filter => { state.queries.push(filter); const index = state.records.findIndex(record => matchesContact(record, filter)); if (index >= 0) state.records.splice(index, 1); return {}; },
    countDocuments: async filter => state.records.filter(record => matchesContact(record, filter)).length,
    find: filter => { let skip = 0, limit = Infinity; const q = { select: () => q, sort: () => q, skip: n => { skip = n; return q; }, limit: n => { limit = n; return q; }, lean: () => q, exec: async () => { state.queries.push(filter); return state.records.filter(record => matchesContact(record, filter)).slice(skip, skip + limit); } }; return q; },
  };
  const mocks = {
    '@/auth': { auth: async () => state.session }, '@/models/Bookmark': model,
    '@/lib/mongodb': { connectDB: async () => { if (state.dbFails) throw Error('db-failed'); } },
    '@/lib/require-user': { getVerifiedUser: verified, requireUser },
    '@/lib/bookmark-cookie': { maxTemporaryBookmarks: 15, readTemporaryBookmarks: async () => structuredClone(state.cookie), writeTemporaryBookmarks: async items => { state.cookie = structuredClone(items); } },
    '@/lib/bookmark-content': { resolveBookmarkContent: async targets => new Map(targets.filter(target => !state.unavailable.includes(target.id)).map(target => [`${target.type}:${target.id}`, { ...target, title: 'Actual public title', summary: 'Actual summary', href: '/' }])) },
  };
  return { state, mocks, model, service: load('lib/bookmarks.ts', mocks) };
}
test('Bookmark schema declares stable immutable identity and unique owner/content compound index', () => {
  const Model = load('models/Bookmark.ts').default;
  assert.ok(Model.schema.indexes().some(([keys, options]) => keys.userId === 1 && keys.contentType === 1 && keys.contentId === 1 && options.unique));
  for (const key of ['userId', 'contentType', 'contentId']) assert.equal(Model.schema.path(key).options.immutable, true);
  assert.equal(Model.schema.path('email'), undefined);
});
test('bookmark cookies validate signatures, structures, duplicates, types, capacity and flags without storing content', async () => {
  const secret = 'isolated-test-secret-'.repeat(3), values = new Map(), written = [];
  const cookie = load('lib/bookmark-cookie.ts', { '@/lib/server-env': { getAuthSecret: () => secret }, 'next/headers': { cookies: async () => ({ get: name => ({ value: values.get(name) }), set: (...args) => written.push(args) }) } });
  const item = { type: 'post', id: 'mongodb-atlas-connection' };
  const token = cookie.encodeBookmarkCookie([item, item]); assert.deepEqual(cookie.decodeBookmarkCookie(token), [item]);
  for (const invalid of [null, {}, 'broken', token + 'x', 'x'.repeat(3501)]) assert.deepEqual(cookie.decodeBookmarkCookie(invalid), []);
  const sign = data => { const payload = Buffer.from(JSON.stringify(data)).toString('base64url'); return `${payload}.${require('node:crypto').createHmac('sha256', secret).update(`bookmarks:v1:${payload}`).digest('hex')}`; };
  for (const invalid of [{}, [null], [{ type: 'admin', id: testUserId }], [{ type: 'project', id: 'slug-not-objectid' }], [{ ...item, role: 'admin' }], Array(16).fill(item)]) assert.deepEqual(cookie.decodeBookmarkCookie(sign(invalid)), []);
  assert.throws(() => cookie.encodeBookmarkCookie(Array(16).fill(item)), /limit/);
  const largest = Array.from({ length: 15 }, (_, i) => ({ type: 'post', id: `a${i}-` + 'x'.repeat(110) })); assert.ok(Buffer.byteLength(cookie.encodeBookmarkCookie(largest)) <= 3500);
  await cookie.writeTemporaryBookmarks([item]); const flags = written[0][2]; assert.equal(flags.httpOnly, true); assert.equal(flags.sameSite, 'lax'); assert.equal(flags.path, '/'); assert.equal(flags.maxAge, 2592000); assert.equal(flags.secure, process.env.NODE_ENV === 'production');
  assert.ok(!Buffer.from(token.split('.')[0], 'base64url').toString().includes('title'));
  await cookie.writeTemporaryBookmarks([]); assert.equal(written[1][2].maxAge, 0);
});

test('bookmark v2 validates signed server expiry and preserves v1 temporary saves without granting account authority', () => {
  const secret = 'isolated-test-secret-with-at-least-32-characters';
  const cookie = load('lib/bookmark-cookie.ts', { '@/lib/server-env': { getAuthSecret: () => secret } });
  const now = 1800000000000, items = [{ type: 'post', id: 'mongodb-atlas-connection' }];
  const token = cookie.encodeBookmarkCookie(items, now); assert.ok(token.startsWith('v2.')); assert.deepEqual(cookie.decodeBookmarkCookie(token, now), items);
  assert.deepEqual(cookie.decodeBookmarkCookie(token, now + cookie.bookmarkCookieLifetime * 1000), []); assert.deepEqual(cookie.decodeBookmarkCookie(token, now - 1000), []);
  const sign = (data, version) => { const payload = Buffer.from(JSON.stringify(data)).toString('base64url'), signature = require('node:crypto').createHmac('sha256', secret).update(`bookmarks:${version}:${payload}`).digest('hex'); return `${version === 'v2' ? 'v2.' : ''}${payload}.${signature}`; };
  assert.deepEqual(cookie.decodeBookmarkCookie(sign(items, 'v1'), now), items);
  for (const envelope of [{ items, expiresAt: '9999999999' }, { items, expiresAt: 9999999999 }, { items, expiresAt: Math.floor(now / 1000) }, { items, expiresAt: Math.floor(now / 1000) + 100, role: 'admin' }]) assert.deepEqual(cookie.decodeBookmarkCookie(sign(envelope, 'v2'), now), []);
  const changed = token.replace('v2.', 'v1.'); assert.deepEqual(cookie.decodeBookmarkCookie(changed, now), []);
});
test('guest bookmarks add/remove explicitly and idempotently with capacity and private-content protection', async () => {
  const f = bookmarkRepository({ session: null });
  await f.service.saveBookmark('project', testUserId); await f.service.saveBookmark('project', testUserId); assert.equal(f.state.cookie.length, 1); assert.equal(f.state.records.length, 0);
  await f.service.removeBookmark('project', testUserId); await f.service.removeBookmark('project', testUserId); assert.equal(f.state.cookie.length, 0);
  f.state.unavailable = ['hidden-post']; await assert.rejects(f.service.saveBookmark('post', 'hidden-post'), /unavailable/);
  f.state.cookie = Array.from({ length: 15 }, (_, i) => ({ type: 'post', id: `post-${i}` })); await assert.rejects(f.service.saveBookmark('post', 'another-post'), /limit/);
});
test('member bookmarks tolerate concurrent repeated saves and ownership is derived exclusively from verified account', async () => {
  const f = bookmarkRepository();
  await Promise.all(Array.from({ length: 5 }, () => f.service.saveBookmark('project', testUserId))); assert.equal(f.state.records.length, 1); assert.equal(f.state.records[0].userId, `member:${testUserId}`);
  f.state.records.push({ userId: `member:${otherUserId}`, contentType: 'project', contentId: testUserId, createdAt: new Date(0) });
  await f.service.removeBookmark('project', testUserId); assert.equal(f.state.records.length, 1); assert.equal(f.state.records[0].userId, `member:${otherUserId}`);
  const own = await f.service.getOwnBookmarks({ userId: `member:${otherUserId}` }); assert.equal(own.items.length, 0);
  f.state.active = false; await assert.rejects(f.service.saveBookmark('post', 'anything'), /unavailable/); await assert.rejects(f.service.getOwnBookmarks(), /denied/);
});
test('temporary merge requires explicit confirmation, preserves partial failures and is repeatable without duplicate rows', async () => {
  const items = ['success', 'failed', 'hidden'].map(id => ({ type: 'post', id }));
  const f = bookmarkRepository({ cookie: items, failIds: ['failed'], unavailable: ['hidden'] });
  await assert.rejects(f.service.mergeTemporaryBookmarks('no'), /Confirmation/); assert.equal(f.state.records.length, 0);
  const result = await f.service.mergeTemporaryBookmarks('yes'); assert.deepEqual(result, { saved: 1, remaining: 2 }); assert.deepEqual(f.state.cookie.map(item => item.id), ['failed', 'hidden']);
  f.state.failIds = []; await f.service.mergeTemporaryBookmarks('yes'); assert.equal(f.state.records.length, 2); assert.deepEqual(f.state.cookie.map(item => item.id), ['hidden']);
  await f.service.mergeTemporaryBookmarks('yes'); assert.equal(f.state.records.length, 2);
  const broken = bookmarkRepository({ cookie: items, dbFails: true }); await assert.rejects(broken.service.mergeTemporaryBookmarks('yes'), /db-failed/); assert.deepEqual(broken.state.cookie, items);
});
test('bookmark lists batch-resolve current public metadata and exclude unavailable entries without exposing saved titles', async () => {
  const f = bookmarkRepository({ records: [{ userId: `member:${testUserId}`, contentType: 'post', contentId: 'hidden', createdAt: new Date(0) }, { userId: `member:${testUserId}`, contentType: 'post', contentId: 'visible', createdAt: new Date(0) }], unavailable: ['hidden'] });
  const data = await f.service.getOwnBookmarks(); assert.equal(data.items.length, 1); assert.equal(data.items[0].id, 'visible'); assert.equal(data.items[0].title, 'Actual public title');
  assert.deepEqual(f.state.queries[0], { userId: `member:${testUserId}` });
});
test('content resolution uses stable project IDs and rejects draft/deleted blog fallback in batched queries', async () => {
  const legacy = load('lib/post-legacy.ts').legacyPosts;
  const projects = [{ _id: testUserId, slug: 'changed-slug', title: 'Public', summary: 'Summary' }, { _id: otherUserId, slug: 'hidden', title: 'SECRET', published: false }];
  const posts = [{ publicId: legacy[0].id, title: 'SECRET DRAFT', status: 'draft', deletedAt: null }, { publicId: legacy[1].id, status: 'published', deletedAt: new Date(0) }];
  const calls = [];
  const model = (rows, type) => ({ find: filter => { calls.push({ type, filter }); const q = { select: () => q, lean: () => q, exec: async () => rows.filter(row => matchesContact(row, filter)) }; return q; } });
  const resolver = load('lib/bookmark-content.ts', { '@/models/Project': model(projects, 'project'), '@/models/Post': model(posts, 'post'), '@/lib/mongodb': { connectDB: async () => {} } });
  const data = await resolver.resolveBookmarkContent([{ type: 'project', id: testUserId }, { type: 'project', id: otherUserId }, ...legacy.map(post => ({ type: 'post', id: post.id }))]);
  assert.equal(data.get(`project:${testUserId}`).href, '/projects/changed-slug'); assert.equal(data.has(`project:${otherUserId}`), false);
  assert.equal(data.has(`post:${legacy[0].id}`), false); assert.equal(data.has(`post:${legacy[1].id}`), false); assert.equal(data.has(`post:${legacy[2].id}`), true); assert.equal(calls.length, 3);
  assert.ok(!JSON.stringify([...data]).includes('SECRET'));
});
test('personal request limits use independent account and IP budgets and fail closed before expensive operations', async () => {
  const calls = [];
  const limiter = load('lib/request-rate-limit.ts', { '@/lib/server-env': testEnv, '@/lib/contacts': { consumeContactRateLimit: async (key, max) => { calls.push({ key, max }); return true; } } });
  for (const name of ['bookmarkAdd', 'bookmarkRemove', 'bookmarkMerge', 'profileName', 'profilePassword']) assert.equal(await limiter.consumePersonalOperation(name, `member:${testUserId}`, new Headers()), true);
  assert.deepEqual(calls.map(row => row.max), [100, 40, 120, 60, 15, 5, 15, 5, 15, 5]); assert.ok(calls.every(row => !row.key.includes(testUserId)));
  const broken = load('lib/request-rate-limit.ts', { '@/lib/server-env': testEnv, '@/lib/contacts': { consumeContactRateLimit: async () => { throw Error(); } } }); assert.equal(await broken.consumePersonalOperation('profilePassword', `member:${testUserId}`, new Headers()), false);
});
test('session-version checks support legacy zero versions, reject old JWTs after changes, and return only safe profile fields', async () => {
  let version;
  const service = load('lib/member-session.ts', { '@/lib/mongodb': { connectDB: async () => {} }, '@/models/User': { findOne: filter => ({ select: projection => ({ lean: () => ({ exec: async () => { if (projection.role) return { role: 'user', active: true, sessionVersion: version }; assert.deepEqual(projection, { name: 1, email: 1 }); return matchesContact({ _id: testUserId, role: 'user', active: true, sessionVersion: version }, filter) ? { name: 'Current name', email: 'member@example.com' } : null; } }) }) }) } });
  assert.ok(await service.currentMemberSession(testUserId, undefined)); version = 1; assert.equal(await service.currentMemberSession(testUserId, undefined), null); assert.equal(await service.currentMemberSession(testUserId, 0), null); assert.ok(await service.currentMemberSession(testUserId, 1));
  for (const bad of [-1, '1', {}, NaN]) assert.throws(() => service.memberVersionFilter(bad), /Invalid/);
  const configuration = authConfiguration().config;
  const token = configuration.callbacks.jwt({ token: {}, user: { id: `member:${testUserId}`, role: 'user', accountType: 'member', sessionVersion: 2 } }); assert.equal(token.sessionVersion, 2);
  assert.equal((await configuration.callbacks.session({ session: { user: {} }, token })).user.sessionVersion, undefined);
});
function profileRepository(initial = {}) {
  const state = { session: memberSession(testUserId), active: true, doc: { _id: testUserId, name: 'Old name', email: 'member@example.com', createdAt: new Date(0), passwordHash: 'old-hash', sessionVersion: 0, role: 'user', active: true }, writes: [], comparisons: 0, hashes: 0, ...initial };
  const requireUser = async () => { if (!state.active || !state.session) throw Error('denied'); return state.session; };
  const model = { findOne: () => ({ select: () => ({ lean: () => ({ exec: async () => state.doc }) }) }), updateOne: async (filter, update) => { if (!matchesContact(state.doc, filter)) return { matchedCount: 0 }; state.writes.push({ filter, update }); Object.assign(state.doc, update.$set); if (update.$inc) state.doc.sessionVersion = (state.doc.sessionVersion || 0) + update.$inc.sessionVersion; return { matchedCount: 1 }; } };
  const mocks = { '@/lib/require-user': { requireUser }, '@/lib/mongodb': { connectDB: async () => {} }, '@/models/User': model, '@/models/AdminUser': model, bcryptjs: { compare: async (password, hash) => { state.comparisons++; return password === 'correct-old-password' && hash === 'old-hash'; }, hash: async (password, cost) => { state.hashes++; assert.equal(cost, 12); return 'new-hash'; } } };
  return { state, mocks, service: load('lib/profile.ts', mocks) };
}
test('profile DTO never exposes hashes/internal state; nickname update selects only own allowed field', async () => {
  const f = profileRepository(); const profile = await f.service.getOwnProfile(); assert.deepEqual(Object.keys(profile).sort(), ['createdAt', 'email', 'isMember', 'name']);
  await f.service.changeOwnNickname('New_name'); assert.deepEqual(f.state.writes[0].update, { $set: { name: 'New_name' } }); assert.equal(f.state.writes[0].filter._id, testUserId); assert.equal(f.state.doc.role, 'user'); assert.equal(f.state.doc.passwordHash, 'old-hash');
  for (const name of [{ $set: {} }, '<script>x</script>', 'x', 'a'.repeat(31)]) await assert.rejects(f.service.changeOwnNickname(name), /Invalid/);
  f.state.session = adminSession; await assert.rejects(f.service.changeOwnNickname('New_name'), /Members only/); await assert.rejects(f.service.changeOwnPassword('correct-old-password', 'new-password-123', 'new-password-123'), /Members only/);
});
test('password changes verify old password, enforce byte policy, hash at cost 12 and atomically increment session version', async () => {
  const f = profileRepository();
  await assert.rejects(f.service.changeOwnPassword('incorrect', 'new-password-123', 'new-password-123'), /failed/); assert.equal(f.state.hashes, 0);
  for (const password of ['short', '한'.repeat(25)]) await assert.rejects(f.service.changeOwnPassword('correct-old-password', password, password), /Invalid/);
  await assert.rejects(f.service.changeOwnPassword('correct-old-password', 'new-password-123', 'different'), /Invalid/);
  await f.service.changeOwnPassword('correct-old-password', 'new-password-123', 'new-password-123'); assert.equal(f.state.doc.passwordHash, 'new-hash'); assert.equal(f.state.doc.sessionVersion, 1); assert.equal(f.state.hashes, 1);
  assert.equal(f.state.writes[0].filter.passwordHash, 'old-hash'); assert.deepEqual(f.state.writes[0].update.$inc, { sessionVersion: 1 });
});
test('profile Actions apply limits before password comparison/hash and never forward role, email or owner IDs', async () => {
  const f = profileRepository(); let allowed = false; const paths = [];
  const actions = load('actions/profile.ts', { ...f.mocks, '@/lib/profile': f.service, '@/lib/mypage': {}, '@/auth': { signOut: async options => { throw Error(options.redirectTo); } }, '@/lib/request-rate-limit': { consumePersonalOperation: async () => allowed }, 'next/headers': { headers: async () => new Headers() }, 'next/cache': { revalidatePath: path => paths.push(path) }, 'next/navigation': { redirect: path => { throw Error(path); } } });
  const data = new FormData(); for (const [key, value] of Object.entries({ name: 'New_name', currentPassword: 'correct-old-password', password: 'new-password-123', confirmation: 'new-password-123', role: 'admin', email: 'forged@example.com', userId: otherUserId })) data.set(key, value);
  await assert.rejects(actions.changePasswordAction(data), /error=password/); assert.equal(f.state.comparisons, 0); assert.equal(f.state.hashes, 0);
  allowed = true; await assert.rejects(actions.changeNicknameAction(data), /saved=1/); assert.equal(f.state.doc.email, 'member@example.com'); assert.equal(f.state.doc.role, 'user');
  await assert.rejects(actions.changePasswordAction(data), /login\?changed=1/); assert.ok(paths.includes('/mypage'));
});
test('mypage likes resolve only verified account actors and public projects; removal never toggles back on', async () => {
  let pipeline, removal;
  const service = load('lib/mypage.ts', { '@/lib/require-user': { requireUser: async () => memberSession(testUserId) }, '@/lib/mongodb': { connectDB: async () => {} }, '@/lib/profile': {}, '@/lib/bookmarks': {}, '@/models/Project': { collection: { name: 'projects' } }, '@/models/ProjectLike': { aggregate: value => { pipeline = value; return { exec: async () => [{ meta: [{ total: 1 }], items: [{ _id: 'public-project', title: 'Public title' }] }] }; }, deleteMany: async filter => { removal = filter; } } });
  const data = await service.getOwnLikes({ userId: otherUserId }); assert.equal(data.total, 1); assert.deepEqual(pipeline[0].$match.userId, { $in: [`user:member:${testUserId}`] }); assert.ok(pipeline.some(stage => stage.$match?.['project.published']?.$ne === false));
  await service.removeOwnLike('public-project'); assert.deepEqual(removal, { projectSlug: 'public-project', userId: { $in: [`user:member:${testUserId}`] } });
});
test('Proxy protects all mypage paths for anonymous requests while allowing authenticated member routing', async () => {
  for (const identity of [null, { id: `member:${testUserId}`, role: 'user', accountType: 'member' }]) {
    const route = load('proxy.ts', { 'next-auth/jwt': { getToken: async () => identity }, 'next/server': { NextResponse: { next: () => 'allowed', redirect: url => url.pathname } }, '@/lib/server-env': testEnv });
    for (const pathname of ['/mypage', '/mypage/profile', '/mypage/bookmarks', '/mypage/likes', '/mypage/guestbook']) assert.equal(await route.proxy({ url: `https://example.com${pathname}`, nextUrl: new URL(`https://example.com${pathname}`) }), identity ? 'allowed' : '/login');
  }
});

test('Auth.js invalidates stale member sessions without exposing version and preserves legacy administrators', async () => {
  const token = { id: `member:${testUserId}`, role: 'user', accountType: 'member', sessionVersion: 0 };
  const invalid = authConfiguration({ sessionProfile: null }).config;
  assert.equal((await invalid.callbacks.session({ session: { user: {} }, token })).user.id, '');
  const current = authConfiguration({ sessionProfile: { name: 'Updated name', email: 'member@example.com' } }).config;
  const session = await current.callbacks.session({ session: { user: {} }, token: { ...token, sessionVersion: 1 } });
  assert.equal(session.user.name, 'Updated name'); assert.equal(session.user.sessionVersion, undefined);
  assert.equal((await invalid.callbacks.session({ session: { user: {} }, token: { id: testUserId, role: 'admin' } })).user.id, testUserId);
});
test('bookmark Actions use explicit operations and account gates, ignore owner input, and refresh detail/list paths', async () => {
  const f = bookmarkRepository(); let allowed = true; const paths = [];
  const actions = load('actions/bookmarks.ts', { ...f.mocks, '@/lib/bookmarks': f.service, '@/lib/request-rate-limit': { consumePersonalOperation: async () => allowed }, 'next/headers': { headers: async () => new Headers() }, 'next/cache': { revalidatePath: path => paths.push(path) }, 'next/navigation': { redirect: path => { throw Error(path); } } });
  const data = new FormData(); for (const [key, value] of Object.entries({ type: 'post', id: 'public-post', operation: 'add', userId: otherUserId, role: 'admin' })) data.set(key, value);
  assert.equal((await actions.bookmarkAction({}, data)).ok, true); assert.equal(f.state.records[0].userId, `member:${testUserId}`);
  allowed = false; data.set('operation', 'remove'); assert.equal((await actions.bookmarkAction({}, data)).ok, false); assert.equal(f.state.records.length, 1);
  allowed = true; assert.equal((await actions.bookmarkAction({}, data)).ok, true); assert.equal(f.state.records.length, 0);
  f.state.active = false; data.set('operation', 'add'); assert.equal((await actions.bookmarkAction({}, data)).ok, false); assert.equal(f.state.cookie.length, 0);
  for (const path of ['/projects/[id]', '/devlog/[id]', '/mypage/bookmarks', '/bookmarks']) assert.ok(paths.includes(path));
});
test('mypage overview scopes all counts to its verified owner and propagates database failures', async () => {
  const filters = []; const count = name => ({ countDocuments: async filter => { filters.push({ name, filter }); return 2; } });
  const service = load('lib/mypage.ts', { '@/lib/require-user': { requireUser: async () => memberSession(testUserId) }, '@/lib/mongodb': { connectDB: async () => {} }, '@/lib/profile': { getOwnProfile: async () => ({ name: 'Own', email: 'own@example.com' }) }, '@/lib/bookmarks': { getOwnBookmarks: async () => ({ items: [] }) }, '@/models/Bookmark': count('bookmarks'), '@/models/Contact': count('contacts'), '@/models/GuestbookEntry': count('guestbook'), '@/models/Project': { collection: { name: 'projects' } }, '@/models/ProjectLike': { aggregate: () => ({ exec: async () => [{ meta: [], items: [] }] }) } });
  const result = await service.getMypageOverview(); assert.equal(result.counts.contacts, 2);
  assert.deepEqual(filters, [{ name: 'bookmarks', filter: { userId: `member:${testUserId}` } }, { name: 'contacts', filter: { authorType: 'member', ownerId: `member:${testUserId}` } }, { name: 'guestbook', filter: { authorId: `member:${testUserId}` } }]);
  const broken = load('lib/mypage.ts', { '@/lib/require-user': { requireUser: async () => memberSession(testUserId) }, '@/lib/mongodb': { connectDB: async () => { throw Error('db-offline'); } }, '@/lib/profile': {}, '@/lib/bookmarks': {} }); await assert.rejects(broken.getMypageOverview(), /db-offline/);
});

function matchesInteraction(record, filter) {
  return Object.entries(filter).every(([key, value]) => {
    if (key === '$or') return value.some(part => matchesInteraction(record, part));
    const actual = key.split('.').reduce((row, part) => Array.isArray(row) ? row.map(item => item[part]) : row?.[part], record);
    if (value instanceof RegExp) return value.test(actual || '');
    if (value && typeof value === 'object' && !(value instanceof Date)) return Object.entries(value).every(([operator, expected]) => {
      if (operator === '$in') return Array.isArray(actual) ? actual.some(item => expected.includes(item)) : expected.includes(actual);
      if (operator === '$ne') return actual !== expected;
      if (operator === '$exists') return (actual !== undefined) === expected;
      if (operator === '$gte') return actual >= expected;
      if (operator === '$lt') return actual < expected;
      throw Error(`Unknown isolated query operator ${operator}`);
    });
    return value === null ? actual === undefined || actual === null : actual instanceof Date && value instanceof Date ? actual.getTime() === value.getTime() : actual === value;
  });
}
function contentInteractionRepository(initial = {}) {
  const state = { session: memberSession(testUserId), active: true, allowed: true, adminCalls: 0, projects: [{ _id: testUserId, slug: 'current-project', title: 'Actual project', createdAt: new Date('2020-01-01') }], posts: [{ publicId: 'original-post', title: 'Actual post', status: 'published', deletedAt: null }], likes: [], comments: [], writes: [], rates: [], counters: [], receipts: new Set(), requestHeaders: new Headers(), ...initial };
  const verified = async () => state.active ? state.session : null;
  const requireUser = async () => { const session = await verified(); if (!session) throw Error('user-denied'); return session; };
  const requireAdmin = async () => { state.adminCalls++; const session = await requireUser(); if (session.user.role !== 'admin' || state.revokeAt === state.adminCalls) throw Error('admin-denied'); return session; };
  const query = (rows, filter = {}, single = false) => {
    let skip = 0, limit = Infinity, projection, order;
    const q = { select: value => { projection = value; return q; }, sort: value => { order = value; return q; }, skip: value => { skip = value; return q; }, limit: value => { limit = value; return q; }, lean: () => q, exec: async () => {
      let found = rows.filter(row => matchesInteraction(row, filter));
      if (order) found = [...found].sort((a, b) => { for (const [key, direction] of Object.entries(order)) { if (a[key] < b[key]) return -direction; if (a[key] > b[key]) return direction; } return 0; });
      found = found.slice(skip, skip + limit).map(row => Object.fromEntries(Object.entries(structuredClone(row)).filter(([key]) => !projection || key === '_id' || projection[key])));
      return single ? found[0] || null : found;
    } }; return q;
  };
  const store = name => ({
    init: async () => {}, find: filter => query(state[name], filter), exists: async filter => state[name].some(row => matchesInteraction(row, filter)), countDocuments: async filter => state[name].filter(row => matchesInteraction(row, filter)).length,
    create: async fields => { const record = { _id: String(state[name].length + 1).padStart(24, '0'), createdAt: new Date(), updatedAt: new Date(), ...fields }; state[name].push(record); state.writes.push({ name, create: fields }); return record; },
    updateOne: async (filter, update, options) => { const record = state[name].find(row => matchesInteraction(row, filter)); if (record) { Object.assign(record, update.$set || {}); state.writes.push({ name, filter, update, options }); return { matchedCount: 1 }; } if (options?.upsert) { const fields = update.$setOnInsert; state[name].push({ _id: String(state[name].length + 1).padStart(24, '0'), createdAt: new Date(), updatedAt: new Date(), ...fields }); state.writes.push({ name, filter, update }); return { matchedCount: 0 }; } return { matchedCount: 0 }; },
    deleteOne: async filter => { const index = state[name].findIndex(row => matchesInteraction(row, filter)); if (index < 0) return { deletedCount: 0 }; state[name].splice(index, 1); state.writes.push({ name, filter, delete: true }); return { deletedCount: 1 }; },
    deleteMany: async filter => { const before = state[name].length; state[name] = state[name].filter(row => !matchesInteraction(row, filter)); state.writes.push({ name, filter, delete: true }); return { deletedCount: before - state[name].length }; },
  });
  let transactionTail = Promise.resolve();
  const db = { startSession: async () => ({ endSession: async () => {}, withTransaction: async fn => {
    const previous = transactionTail; let release; transactionTail = new Promise(resolve => { release = resolve; }); await previous;
    const counters = structuredClone(state.counters), receipts = new Set(state.receipts);
    try { await fn(); } catch (error) { state.counters = counters; state.receipts = receipts; throw error; } finally { release(); }
  } }) };
  const counter = { init: async () => {}, findOne: filter => query(state.counters, filter, true), updateOne: async (filter, update, options) => {
    let record = state.counters.find(row => matchesInteraction(row, filter));
    if (!record && options?.upsert) { record = { ...filter, views: 0 }; state.counters.push(record); }
    if (!record) return { matchedCount: 0 };
    if (update.$inc) { if (state.failIncrement) throw Error('counter-failed'); assert.equal(update.$inc.views, 1); assert.ok(options.session); record.views += update.$inc.views; }
    return { matchedCount: 1 };
  } };
  const mocks = {
    '@/auth': { auth: async () => state.session }, '@/lib/mongodb': { connectDB: async () => { if (state.dbFails) throw Error('db-offline'); return db; } }, '@/lib/require-user': { getVerifiedUser: verified, requireUser }, '@/lib/require-admin': { requireAdmin },
    '@/lib/guestbook': { getGuestbookActor: async () => { await requireUser(); return { id: state.session.user.id, name: 'Current DB Name' }; } },
    '@/lib/visitor-identity': { visitorCookieName: 'visitor', getVisitorId: async () => testVisitorId, decodeVisitor: () => state.signedVisitor ? { id: testVisitorId } : null },
    'next/headers': { cookies: async () => ({ get: () => ({ value: 'signed-token' }) }), headers: async () => state.requestHeaders },
    '@/lib/request-rate-limit': { consumeInteractionLimit: async (operation, identity) => { state.rates.push({ operation, identity }); return state.allowed; }, getClientFingerprint: () => 'isolated-shared-ip-hash', hashRateLimitKey: identity => require('node:crypto').createHash('sha256').update(identity).digest('hex') },
    '@/models/Project': { findOne: filter => query(state.projects, filter, true), find: filter => query(state.projects, filter) }, '@/models/Post': { find: filter => query(state.posts, filter) },
    '@/models/ProjectLike': store('likes'), '@/models/ProjectComment': store('comments'), '@/models/ContentView': { ContentView: counter, ViewReceipt: { init: async () => {}, create: async (rows, options) => { assert.ok(options.session); for (const record of rows) { const key = `${record.contentType}:${record.contentId}:${record.actorHash}:${record.window}`; if (state.receipts.has(key)) throw Object.assign(Error('duplicate receipt'), { code: 11000 }); state.receipts.add(key); assert.ok(!record.actorHash.includes(testUserId)); } } } },
    '@/lib/posts': { getPublicPost: async id => { const post = state.posts.find(post => post.publicId === id); return post?.status === 'published' && !post.deletedAt ? { id, title: post.title } : null; } },
    '@/lib/bookmark-content': { resolveBookmarkContent: async items => new Map(items.flatMap(item => { const post = state.posts.find(post => post.publicId === item.id && post.status === 'published' && !post.deletedAt); return post ? [[`post:${item.id}`, { ...item, title: post.title, href: `/devlog/${item.id}` }]] : []; })) },
  };
  return { state, mocks, service: load('lib/content-interactions.ts', mocks) };
}
test('stable interaction schemas retain old indexes and declare partial stable uniqueness and view receipt TTL indexes', () => {
  const Like = load('models/ProjectLike.ts').default, Comment = load('models/ProjectComment.ts').default;
  assert.ok(Like.schema.indexes().some(([keys, options]) => keys.projectSlug === 1 && keys.userId === 1 && options.unique));
  assert.ok(Like.schema.indexes().some(([keys, options]) => keys.projectId === 1 && options.unique && options.partialFilterExpression));
  assert.ok(Like.schema.indexes().some(([keys, options]) => keys.postId === 1 && options.unique && options.partialFilterExpression));
  assert.equal(Comment.schema.path('status').options.default, 'visible');
  const { ContentView, ViewReceipt } = load('models/ContentView.ts');
  assert.ok(ContentView.schema.indexes().some(([, options]) => options.unique));
  assert.ok(ViewReceipt.schema.indexes().some(([keys, options]) => keys.actorHash === 1 && keys.window === 1 && options.unique));
  assert.ok(ViewReceipt.schema.indexes().some(([keys, options]) => keys.expiresAt === 1 && options.expireAfterSeconds === 0));
});
test('new likes are explicit/idempotent, stable across slug renames, separate project/post namespaces and preserve document counts', async () => {
  const f = contentInteractionRepository();
  await Promise.all(Array.from({ length: 8 }, () => f.service.setContentLike('project', testUserId, 'add')));
  assert.equal(f.state.likes.length, 1); assert.equal(f.state.likes[0].projectId, testUserId); assert.equal(f.state.likes[0].userId, `user:member:${testUserId}`);
  f.state.projects[0].slug = 'renamed'; assert.equal((await f.service.contentSummary('project', testUserId)).likes, 1);
  await f.service.setContentLike('post', 'original-post', 'add'); assert.equal(f.state.likes.length, 2);
  await f.service.setContentLike('project', testUserId, 'remove'); await f.service.setContentLike('project', testUserId, 'remove'); assert.equal(f.state.likes.length, 1);
});
test('legacy slug rows use verified chronology, survive recorded renames, and are not assigned to a recreated later project', async () => {
  const legacy = { _id: testCommentId, projectSlug: 'old-slug', userId: `user:member:${testUserId}`, createdAt: new Date('2022-01-01') };
  const f = contentInteractionRepository({ likes: [legacy], projects: [{ _id: testUserId, title: 'Renamed', slug: 'new-slug', createdAt: new Date('2020-01-01'), interactionSlugSince: new Date('2023-01-01'), interactionHistory: [{ slug: 'old-slug', from: new Date('2020-01-01'), until: new Date('2023-01-01') }] }] });
  assert.equal((await f.service.contentSummary('project', testUserId)).likes, 1);
  await f.service.setContentLike('project', testUserId, 'add'); assert.equal(f.state.likes.length, 1);
  f.state.projects = [{ _id: otherUserId, slug: 'old-slug', title: 'New owner', createdAt: new Date('2024-01-01') }];
  assert.equal((await f.service.contentSummary('project', otherUserId)).likes, 0); assert.equal(f.state.likes.length, 1);
});
test('member and guest project comments retain policy while post comments require a currently verified account', async () => {
  const f = contentInteractionRepository();
  await f.service.createContentComment('project', testUserId, '<script>literal</script>', 'Forged name');
  assert.equal(f.state.comments[0].authorName, 'Current DB Name'); assert.equal(f.state.comments[0].authorId, `user:member:${testUserId}`);
  f.state.session = null; await f.service.createContentComment('project', testUserId, 'Guest text', 'Guest'); assert.equal(f.state.comments[1].authorId, `visitor:${testVisitorId}`);
  await assert.rejects(f.service.createContentComment('post', 'original-post', 'Guest post comment', 'Guest'), /Login/);
  f.state.session = memberSession(testUserId); await f.service.createContentComment('post', 'original-post', 'Member blog comment'); assert.equal(f.state.comments[2].postId, 'original-post');
});
test('comment edit/delete queries include exact target and owner and reject cross-account, cross-content and administrator rewriting', async () => {
  const f = contentInteractionRepository(); await f.service.createContentComment('project', testUserId, 'Original'); const cid = f.state.comments[0]._id;
  await f.service.changeOwnComment('project', testUserId, cid, 'update', 'Own edit'); assert.equal(f.state.comments[0].content, 'Own edit');
  const update = f.state.writes.find(row => row.update?.$set?.content); assert.deepEqual(Object.keys(update.update.$set).sort(), ['bodyEditedAt', 'content']); assert.deepEqual(update.filter.authorId, { $in: [`user:member:${testUserId}`] });
  f.state.session = memberSession(otherUserId); await assert.rejects(f.service.changeOwnComment('project', testUserId, cid, 'delete'), /unavailable/);
  f.state.session = adminSession; await assert.rejects(f.service.changeOwnComment('project', testUserId, cid, 'update', 'Admin rewrite'), /unavailable/);
  f.state.session = memberSession(testUserId); await assert.rejects(f.service.changeOwnComment('post', 'original-post', cid, 'delete'), /unavailable/);
  await f.service.changeOwnComment('project', testUserId, cid, 'delete'); assert.equal(f.state.comments.length, 0);
});
test('comment pagination excludes hidden records in the database and exposes edit flags rather than owner IDs', async () => {
  const f = contentInteractionRepository(); for (let i = 0; i < 13; i++) await f.service.createContentComment('project', testUserId, `Text ${i}`);
  f.state.comments[0].status = 'hidden'; const result = await f.service.publicComments('project', testUserId);
  assert.equal(result.total, 12); assert.equal(result.items.length, 10); assert.equal(result.items[0].authorId, undefined); assert.equal(result.items[0].canManage, true);
  assert.equal((await f.service.publicComments('project', testUserId, { page: '2' })).items.length, 2);
});
test('moderation verifies DB administrators again, allows only visibility/delete, and never rewrites original content', async () => {
  const f = contentInteractionRepository(); await f.service.createContentComment('project', testUserId, 'Visitor original'); const cid = f.state.comments[0]._id;
  await assert.rejects(f.service.moderateComment(cid, 'hidden'), /admin-denied/);
  f.state.session = adminSession; await f.service.moderateComment(cid, 'hidden'); assert.equal(f.state.comments[0].content, 'Visitor original'); assert.equal((await f.service.publicComments('project', testUserId)).total, 0);
  await f.service.moderateComment(cid, 'visible'); assert.equal((await f.service.publicComments('project', testUserId)).total, 1);
  await assert.rejects(f.service.moderateComment(cid, 'update'), /Invalid/);
  f.state.revokeAt = f.state.adminCalls + 2; await assert.rejects(f.service.moderateComment(cid, 'delete'), /admin-denied/); assert.equal(f.state.comments.length, 1);
});
test('invalid/inactive/revoked sessions and failed rate stores block all new writes before mutation', async () => {
  const f = contentInteractionRepository({ active: false });
  for (const fn of [s => s.setContentLike('project', testUserId, 'add'), s => s.createContentComment('project', testUserId, 'Text'), s => s.changeOwnComment('project', testUserId, testCommentId, 'delete'), s => s.recordContentView('project', testUserId)]) await assert.rejects(fn(f.service));
  assert.equal(f.state.writes.length, 0); assert.equal(f.state.counters.length, 0);
  f.state.active = true; f.state.allowed = false;
  await assert.rejects(f.service.setContentLike('project', testUserId, 'add'), /limited/); await assert.rejects(f.service.createContentComment('post', 'original-post', 'Text'), /limited/); await assert.rejects(f.service.recordContentView('project', testUserId), /limited/);
  assert.equal(f.state.writes.length, 0);
});
test('private, deleted and nonexistent content never accepts likes, comments or view increments', async () => {
  const f = contentInteractionRepository(); f.state.projects[0].published = false; f.state.posts[0].status = 'draft';
  for (const [type, id] of [['project', testUserId], ['project', otherUserId], ['post', 'original-post'], ['post', 'not-existing']]) {
    for (const fn of [s => s.setContentLike(type, id, 'add'), s => s.createContentComment(type, id, 'Text'), s => s.recordContentView(type, id)]) await assert.rejects(fn(f.service), /unavailable/);
  }
  assert.equal(f.state.writes.length, 0); assert.equal(f.state.counters.length, 0);
});
test('view transaction atomically deduplicates same actor and preserves increments from different concurrent actors', async () => {
  const f = contentInteractionRepository();
  const results = await Promise.all(Array.from({ length: 6 }, () => f.service.recordContentView('project', testUserId)));
  assert.equal(results.filter(result => result.recorded).length, 1); assert.equal(f.state.counters[0].views, 1); assert.equal(f.state.receipts.size, 1);
  f.state.session = memberSession(otherUserId); await f.service.recordContentView('project', testUserId); assert.equal(f.state.counters[0].views, 2);
  await f.service.recordContentView('post', 'original-post'); assert.equal(f.state.counters.find(row => row.contentType === 'post').views, 1);
});
test('failed view increments roll back receipts and permit retry; ordinary reads and prefetch headers never record views', async () => {
  const f = contentInteractionRepository({ failIncrement: true });
  await assert.rejects(f.service.recordContentView('project', testUserId), /counter-failed/); assert.equal(f.state.receipts.size, 0); assert.equal(f.state.counters[0].views, 0);
  f.state.failIncrement = false; assert.equal((await f.service.recordContentView('project', testUserId)).recorded, true);
  const before = f.state.counters[0].views; await f.service.contentSummary('project', testUserId); await f.service.publicComments('project', testUserId); assert.equal(f.state.counters[0].views, before);
  f.state.requestHeaders = new Headers({ 'next-router-prefetch': '1' }); assert.deepEqual(await f.service.recordContentView('post', 'original-post'), { recorded: false }); assert.equal(f.state.counters.length, 1);
});
test('new activity lists derive owner aliases on the server and suppress unavailable content while admin searches escape regex', async () => {
  const f = contentInteractionRepository(); await f.service.createContentComment('post', 'original-post', 'a.*[x]'); await f.service.setContentLike('post', 'original-post', 'add');
  assert.equal((await f.service.commentActivity({ userId: otherUserId })).items.length, 1); assert.equal((await f.service.ownContentLikes({ userId: otherUserId })).items.length, 1);
  f.state.session = memberSession(otherUserId); assert.equal((await f.service.commentActivity()).items.length, 0); assert.equal((await f.service.ownContentLikes()).items.length, 0);
  f.state.session = adminSession; assert.equal((await f.service.commentActivity({ q: 'a.*[x]' }, true)).items.length, 1); assert.equal((await f.service.commentActivity({ q: 'aXYZ' }, true)).items.length, 0);
  f.state.session = memberSession(testUserId); f.state.posts[0].status = 'draft'; assert.equal((await f.service.commentActivity()).items.length, 0); assert.equal((await f.service.ownContentLikes()).items.length, 0);
});
test('interaction validation rejects NoSQL objects, oversized/blank comments, invalid status/pages and preserves literal HTML', () => {
  const validation = load('lib/interaction-validation.ts');
  assert.equal(validation.commentText(' <script>x</script> '), '<script>x</script>');
  for (const value of [{ $ne: '' }, null, '', '  ', 'x'.repeat(1001)]) assert.throws(() => validation.commentText(value));
  for (const params of [{ page: '1001' }, { q: { $ne: '' } }, { q: 'x'.repeat(81) }, { status: 'admin' }, { type: 'user' }]) assert.throws(() => validation.commentQuery(params, true));
  assert.equal(validation.legacyWindows({ slug: 'unverified' }).length, 0);
});
test('explicit legacy linking requires exact record/project IDs, slug and timestamp and never changes authors or text', () => {
  const { approvedLegacyLink } = load('lib/interaction-migration.ts');
  const record = { _id: testCommentId, projectSlug: 'original', createdAt: new Date('2022-01-01'), authorId: 'UNKNOWN', content: 'Original' };
  const project = { _id: testUserId, slug: 'original', createdAt: new Date('2020-01-01') };
  const approval = { recordId: testCommentId, projectId: testUserId, expectedSlug: 'original', createdAt: record.createdAt.toISOString() };
  const operation = approvedLegacyLink(record, project, approval); assert.deepEqual(operation.update, { $set: { projectId: testUserId, contentType: 'project' } });
  assert.throws(() => approvedLegacyLink(record, project, { ...approval, expectedSlug: 'other' })); assert.throws(() => approvedLegacyLink(record, project, { ...approval, createdAt: new Date(0).toISOString() }));
  assert.throws(() => approvedLegacyLink(record, { ...project, createdAt: new Date('2024-01-01') }, approval));
  assert.equal(approvedLegacyLink({ ...record, projectId: testUserId }, project, approval), null); assert.equal(record.authorId, 'UNKNOWN');
});

test('guest likes reuse signed actor state and anonymous view receipts also deduplicate a shared IP', async () => {
  const f = contentInteractionRepository({ session: null, signedVisitor: true });
  await f.service.setContentLike('post', 'original-post', 'add'); await f.service.setContentLike('post', 'original-post', 'add'); assert.equal(f.state.likes.length, 1); assert.equal((await f.service.contentSummary('post', 'original-post')).liked, true);
  await f.service.setContentLike('post', 'original-post', 'remove'); assert.equal(f.state.likes.length, 0);
  await f.service.recordContentView('project', testUserId); assert.equal(f.state.receipts.size, 2);
  const another = load('lib/content-interactions.ts', { ...f.mocks, '@/lib/visitor-identity': { getVisitorId: async () => '22345678-1234-4234-8234-123456789abc' } });
  assert.equal((await another.recordContentView('project', testUserId)).recorded, false); assert.equal(f.state.counters[0].views, 1); assert.equal(f.state.receipts.size, 2);
});
test('original static posts accept separate interactions without automatically creating Post documents, while DB draft shadows block them', async () => {
  const posts = postRepository(); const f = contentInteractionRepository();
  const service = load('lib/content-interactions.ts', { ...f.mocks, '@/lib/posts': { getPublicPost: posts.service.getPublicPost } });
  await service.setContentLike('post', 'mongodb-atlas-connection', 'add'); await service.recordContentView('post', 'mongodb-atlas-connection'); assert.equal(posts.records.length, 0);
  posts.records.push(storedPost('mongodb-atlas-connection', { status: 'draft' }));
  await assert.rejects(service.recordContentView('post', 'mongodb-atlas-connection'), /unavailable/); assert.equal(f.state.counters[0].views, 1);
});
test('comment UI escapes literal HTML, renders edit controls only for owners and never grants administrators a rewrite form', () => {
  const React = require('react'), { renderToStaticMarkup } = require('react-dom/server');
  const commentsModule = load('components/ContentComments.tsx', { react: { ...React, useActionState: () => [{ ok: false, message: '' }, '/test'] }, '@/actions/content-interactions': {}, '@/components/FormSubmitButton': ({ children }) => React.createElement('button', {}, children), '@/components/ConfirmSubmitButton': ({ children }) => React.createElement('button', {}, children), 'next/navigation': { useRouter: () => ({ refresh: () => {} }) } });
  const entry = { id: testCommentId, authorName: '<img src=x>', content: '<script>alert(1)</script>\nPlain', createdAt: new Date(0).toISOString(), updatedAt: new Date(0).toISOString(), canManage: true, status: 'visible' }, target = { type: 'project', id: testUserId, title: 'Project', href: '/projects/actual', windows: [] };
  const own = renderToStaticMarkup(React.createElement(commentsModule.CommentEntry, { entry, target })); assert.ok(own.includes('&lt;script&gt;')); assert.ok(!own.includes('<script>')); assert.ok(!own.includes('<img')); assert.ok(own.includes('name="content"')); assert.ok(own.includes('whitespace-pre-wrap'));
  const admin = renderToStaticMarkup(React.createElement(commentsModule.CommentEntry, { entry, target, admin: true })); assert.ok(!admin.includes('name="content"')); assert.ok(admin.includes('name="operation"'));
});
test('view recording component does nothing on lists/previews and waits for visible detail navigation exactly once per mount', async () => {
  const React = require('react'); const effects = [], calls = [], listeners = new Map();
  const Controls = load('components/InteractionControls.tsx', { react: { ...React, useEffect: effect => effects.push(effect), useRef: () => ({ current: null }), useState: initial => [initial, () => {}], useTransition: () => [false, () => {}] }, 'next/navigation': { useRouter: () => ({ refresh: () => {} }) }, '@/actions/content-interactions': { recordViewAction: async (...args) => { calls.push(args); return { ok: true, views: 1 }; } } }).default;
  const previous = global.document;
  try {
    global.document = { visibilityState: 'hidden', addEventListener: (name, callback) => listeners.set(name, callback), removeEventListener: name => listeners.delete(name) };
    const props = { type: 'project', id: testUserId, href: '/projects/actual', summary: { likes: 0, comments: 0, views: 0, liked: false } };
    Controls(props); effects.shift()(); assert.equal(calls.length, 0); assert.equal(listeners.size, 0);
    Controls({ ...props, recordView: true }); const cleanup = effects.shift()(); assert.equal(calls.length, 0);
    global.document.visibilityState = 'visible'; listeners.get('visibilitychange')(); listeners.get('visibilitychange')(); assert.equal(calls.length, 1); cleanup(); assert.equal(listeners.size, 0);
  } finally { if (previous === undefined) delete global.document; else global.document = previous; }
});
test('reviewed-link CLI without apply never loads DB, secrets or manifest files', () => {
  const vm = require('node:vm'), output = [];
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'link-project-interactions.cjs'), 'utf8'), { process: { argv: ['node', 'script'] }, console: { log: line => output.push(line) }, require: () => { throw Error('No dependency may load'); } });
  assert.ok(output[0].startsWith('No DB access.'));
});
test('new interaction Actions independently enforce owner/admin gates, ignore protected form fields and revalidate affected routes', async () => {
  const f = contentInteractionRepository(), paths = [];
  const actions = load('actions/content-interactions.ts', { ...f.mocks, '@/lib/content-interactions': f.service, 'next/cache': { revalidatePath: path => paths.push(path) } });
  const data = new FormData(); for (const [key, value] of Object.entries({ type: 'project', contentId: testUserId, operation: 'create', content: 'Actual text', authorId: otherUserId, ownerId: otherUserId, role: 'admin', status: 'hidden', authorName: 'Forged' })) data.set(key, value);
  assert.equal((await actions.commentAction({}, data)).ok, true); assert.equal(f.state.comments[0].authorName, 'Current DB Name'); assert.equal(f.state.comments[0].status, 'visible');
  data.set('commentId', f.state.comments[0]._id); data.set('operation', 'hidden'); assert.equal((await actions.moderateCommentAction({}, data)).ok, false);
  f.state.session = adminSession; assert.equal((await actions.moderateCommentAction({}, data)).ok, true); assert.equal(f.state.comments[0].content, 'Actual text');
  data.set('operation', 'update'); data.set('content', 'Illegal rewrite'); assert.equal((await actions.commentAction({}, data)).ok, false);
  assert.equal((await actions.setLikeAction('project', testUserId, 'toggle')).ok, false);
  for (const path of ['/projects', '/devlog', '/mypage/comments', '/mypage/likes', '/admin/comments']) assert.ok(paths.includes(path));
});


test('removed public devlog routes return 404 without reading data', () => {
 for (const file of ['app/devlog/page.tsx', 'app/devlog/[id]/page.tsx']) {
  const page = load(file, {'next/navigation': {notFound: () => {throw Error('404');}}});
  assert.throws(() => page.default(), /404/);
  assert.equal(fs.readFileSync(path.join(__dirname,'..',file),'utf8').includes('@/lib/posts'), false);
 }
});
test('technology display merges authentication into tools and excludes concepts without inventing Docker usage', () => {
 const {calculateTechnologyUsage} = load('lib/technology-usage.ts');
 const items = calculateTechnologyUsage([{id:'a',title:'Example',techStack:['XSS','OWASP','DFS','Next.js 16','React 19','Auth.js','GitHub App / API','Vercel']}], []);
 assert.equal(items.some(item=>['XSS','OWASP','DFS'].includes(item.name)), false);
 assert.equal(items.some(item=>item.category==='Security'), false);
 assert.equal(items.find(item=>item.name==='Auth.js').category, 'Tools');
 assert.equal(items.some(item=>item.name==='Docker'), false);
 assert.ok(items.some(item=>item.name==='Next.js'));
 for(const category of new Set(items.map(item=>item.category))) assert.equal(items.filter(item=>item.category===category).reduce((sum,item)=>sum+item.percentage,0),100);
});


test('custom contact project labels are bounded plain text, separate from verified project snapshots', async () => {
 const f = contactRepository([], {session: memberSession(testUserId)});
 await f.service.createContact({...editableContactFields, customProjectName: '  <script>test</script>  '});
 assert.equal(f.records[0].customProjectName, '<script>test</script>');
 assert.equal(f.records[0].projectId, undefined); assert.equal(f.records[0].projectSnapshot, undefined);
 for(const value of ['', ' ', 'x'.repeat(121), {$ne:null}]) await assert.rejects(f.service.createContact({...editableContactFields, customProjectName:value}));
 await assert.rejects(f.service.createContact({...editableContactFields, projectId:otherUserId, customProjectName:'Other'}));
});
