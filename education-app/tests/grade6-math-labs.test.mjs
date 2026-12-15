import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { test } from 'node:test';

const base = new URL('../public/content/grade-6/math/', import.meta.url);
const source = path => readFileSync(new URL(path, base), 'utf8');
function inlineScript(path) {
  return source(path).match(/<script[^>]*>([\s\S]*?)<\/script>/)[1];
}
const q3 = (n, name) => 'quarter-3/topic-geometry-lesson-' + n + '/miniapps/' + name + '-lab.html';

function sandbox(path, initial = {}) {
  const nodes = {};
  for (const [id, value] of Object.entries(initial)) nodes[id] = { value: String(value), style: {} };
  const getElementById = id => (nodes[id] ??= { value: '', style: {} });
  const ctx = vm.createContext({
    document: { getElementById, documentElement: { scrollHeight: 300 } },
    window: { addEventListener: () => {} }, parent: { postMessage: () => {} },
    ...nodes
  });
  new vm.Script(inlineScript(path)).runInContext(ctx);
  return { ctx, nodes, run: code => vm.runInContext(code, ctx) };
}

test('all 21 Grade 6 Math mini-app scripts parse', () => {
  const paths = readdirSync(base, { recursive: true }).filter(p => p.includes('/miniapps/') && p.endsWith('.html'));
  assert.ok(paths.length >= 21);
  for (const p of paths) assert.doesNotThrow(() => new vm.Script(inlineScript(p)), p);
});
test('rectangular prism checks valid volume, invalid units and blank dimensions', () => {
  const { nodes, run } = sandbox(q3(4, 'prism-volume'), { length: 4, width: 3, height: 2, volumeAnswer: '24 units³' });
  run('checkVolume()'); assert.match(nodes.volumeFeedback.textContent, /^Correct/);
  nodes.volumeAnswer.value = '24 units'; run('checkVolume()'); assert.doesNotMatch(nodes.volumeFeedback.textContent, /^Correct/);
  nodes.length.value = ''; nodes.volumeAnswer.value = '0'; run('checkVolume()'); assert.doesNotMatch(nodes.volumeFeedback.textContent, /^Correct/);
  nodes.length.value = '-4'; nodes.volumeAnswer.value = '-24'; run('checkVolume()'); assert.doesNotMatch(nodes.volumeFeedback.textContent, /^Correct/);
});
test('volume word problem expects cubic centimeters and parses decimeters as distinct units', () => {
  const {nodes, run} = sandbox(q3(5, 'volume-word-problems'), {wordAnswer: '2,400 cm³'});
  run('checkWordProblem()'); assert.match(nodes.wordFeedback.textContent,/^Correct/);
  for (const a of ['2400 m³', '2400 cm²', '2400', '2400 cm³ junk', '']) {
    nodes.wordAnswer.value = a;run('checkWordProblem()');assert.doesNotMatch(nodes.wordFeedback.textContent,/^Correct/,a);
  }
  assert.equal(run("numberValue('180 dm³', 'dm3')"),180);
  assert.ok(Number.isNaN(run("numberValue('180 cm³', 'dm3')")));
});
test('Q3 lessons no longer use unsupported backslash math delimiters', () => {
  const pages = readdirSync(base, { recursive: true }).filter(p => p.startsWith('quarter-3/') && p.endsWith('/content.md'));
  assert.equal(pages.length, 10);
  for (const page of pages) assert.doesNotMatch(source(page), /\\[()[\]]/, page);
});
