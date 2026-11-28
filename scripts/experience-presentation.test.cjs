/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS Node test runner. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
const path = require('node:path');
const filename = path.resolve('lib/experience-presentation.ts');
const instance = new Module(filename, module);
instance.filename = filename;
instance.paths = module.paths;
instance._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText, filename);
const { experienceSections, learningBlocks } = instance.exports;
test('learning presentation preserves authored content without changing source or inventing results', () => {
 const record = {title:'other',overview:'original',process:'process',results:'result',learnings:'learn', detailSections:[{title:'Environment & Tools',subtitle:'env',content:'tools purpose'},{title:'Implementation & Process',subtitle:'impl',content:'my code'},{title:'Results',subtitle:'res',content:'pending capture'}]};
 const before=structuredClone(record); const sections=experienceSections(record);
 assert.deepEqual(record,before); assert.equal(sections.some(s=>s.title==='Environment & Tools'),false);
 assert.ok(sections.some(s=>s.content.includes('tools purpose')&&s.content.includes('my code')));
 assert.ok(sections.some(s=>s.content==='pending capture'));
});
test('algorithm theory is separated from recorded results and does not fabricate submitted code',()=>{
 const sections=experienceSections({title:'알고리즘 구현 및 복잡도 분석',overview:'overview',process:'original process',results:'recorded results',learnings:'learn'});
 assert.ok(sections.some(s=>s.title==='Core Concepts'));
 const theory=sections.find(s=>s.title==='Complexity Analysis'); assert.ok(theory.content.includes('실측 시간이 아닙니다')); assert.ok(theory.content.includes('최악 O(n)'));
 assert.ok(sections.some(s=>s.content==='recorded results')); assert.equal(JSON.stringify(sections).includes('void selectionSort'),false);
});
test('fenced code keeps blank lines and HTML stays literal',()=>{
 const code='```c\nint x = 1;\n\nreturn x;\n```';
 assert.deepEqual(learningBlocks('intro\n\n'+code+'\n\n<script>alert(1)</script>'),['intro',code,'<script>alert(1)</script>']);
});
