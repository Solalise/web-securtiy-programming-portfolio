/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS test harness loads TypeScript with isolated boundaries. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

// Transpile real application modules, injecting DB/auth boundaries to avoid live writes.
function load(relative, mocks = {}) {
  const filename = path.resolve(__dirname, '..', relative);
  const instance = new Module(filename, module);
  instance.filename = filename;
  instance.paths = Module._nodeModulePaths(path.dirname(filename));
  const original = instance.require.bind(instance);
  instance.require = name => {
    if (Object.hasOwn(mocks, name)) return mocks[name];
    if (name === 'server-only') return {};
    if (name.startsWith('.')) return load(path.relative(path.resolve(__dirname, '..'), path.resolve(path.dirname(filename), name + '.ts')), mocks);
    return original(name);
  };
  instance._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, filename);
  return instance.exports;
}
const { parseCaseStudy, isSafeUrl } = load('lib/case-study.ts');
const empty = { developmentSteps: [], problemRecords: [], securityChecks: [] };
const parse = value => parseCaseStudy(JSON.stringify(value));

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
  assert.ok(markup.includes('id="growth-year-2023"'));
  assert.ok(markup.includes('id="growth-year-2026"'));
  assert.ok(!markup.includes('id="growth-year-2025"'));
  assert.ok(markup.includes('최근 기록'));
});

test('growth year click scrolls to its mounted section, selects it and focuses without a second scroll', () => {
  const React = require('react');
  let selected;
  const { default: Timeline } = load('components/GrowthJourneyTimeline.tsx', {
    react: { ...React, useMemo: fn => fn(), useState: () => [0, value => { selected = value; }] },
  });
  const tree = Timeline({ items: [2023, 2026].map(year => ({ key: String(year), date: `${year}-03-01`, title: String(year), type: 'project', description: '원문', technologies: [] })) });
  const buttons = [];
  function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'button') buttons.push(node);
    React.Children.forEach(node.props?.children, walk);
  }
  walk(tree);
  const originalDocument = global.document;
  const originalWindow = global.window;
  const calls = [];
  let reduced = false;
  let exists = true;
  try {
    global.document = { getElementById: id => {
      assert.equal(id, 'growth-year-2026');
      return exists ? { scrollIntoView: options => calls.push(options), focus: options => calls.push(options) } : null;
    } };
    global.window = { matchMedia: () => ({ matches: reduced }) };
    const button = buttons.find(item => item.props['aria-controls'] === 'growth-year-2026');
    assert.ok(button);
    button.props.onClick();
    assert.equal(selected, 1);
    assert.deepEqual(calls, [{ block: 'start', behavior: 'smooth' }, { preventScroll: true }]);
    reduced = true;
    button.props.onClick();
    assert.equal(calls[2].behavior, 'auto');
    exists = false;
    button.props.onClick();
    assert.equal(calls.length, 4);
  } finally {
    global.document = originalDocument;
    global.window = originalWindow;
  }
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
  assert.equal(display.titleBefore, '직접 만들어 보면서,');
  assert.equal(display.titleAfter, '배우고 있습니다.');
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

test('project card preserves authored summary and only shows existing non-planned feature records', () => {
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const { default: Description } = load('components/ProjectCardDescription.tsx');
  const features = ['관리자 CRUD', '관리자 CRUD', '결제 기능 추가 예정', '향후 배포 자동화'];
  const original = [...features];
  const markup = renderToStaticMarkup(React.createElement(Description, { summary: '직접 작성한 프로젝트 설명', features }));
  assert.ok(markup.includes('직접 작성한 프로젝트 설명'));
  assert.ok(markup.includes('관리자 CRUD'));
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
  process.env.AUTH_SECRET = 'test-only-secret';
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
    'next-auth': options => { config = options; return {}; },
    'next-auth/providers/credentials': options => options,
    '@/lib/admin-users': { getAdminByEmail: async () => { lookups++; return null; } },
    '@/lib/login-rate-limit': { consumeLoginAttempt: async () => false },
    bcryptjs: { compare: async () => { throw Error('must not hash'); } },
  });
  assert.equal(await config.providers[0].authorize({ email: 'user@example.com', password: 'secret' }, new Request('http://localhost')), null);
  assert.equal(lookups, 0);
});
test('growth timeline includes actual records and deduplicates linked entries', () => {
  const { buildGrowthJourney } = load('lib/growth.ts', { '@/lib/mongodb': {}, '@/models/GrowthEvent': {} });
  const projects = [{ id: 'one', title: '실제 프로젝트', summary: '설명', learned: ['배운 점'], techStack: ['TypeScript'], period: '2026.10' }];
  const events = [{ id: 'event', date: '2026-10-01', title: '학습 기록', description: '회고', type: 'project', visible: true, technologies: [], linkedProjectId: 'one', growthValue: 0 }];
  assert.equal(buildGrowthJourney(projects, [], [], '2026-11-21').timeline.length, 1);
  const result = buildGrowthJourney(projects, [], events, '2026-11-21').timeline;
  assert.equal(result.length, 1);
  assert.equal(result[0].href, '/projects/one');
  assert.deepEqual(result[0].technologies, ['TypeScript']);
});
