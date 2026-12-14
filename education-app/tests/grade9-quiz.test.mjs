import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { getExamChoiceOrder } from '../src/utils/examChoiceOrder.ts';

const dir = new URL('../public/content/grade-9/', import.meta.url);
const exams = readdirSync(dir, { recursive: true })
  .filter(path => /\/(?:assessment|practice)\.json$/.test(path))
  .sort();
const read = path => JSON.parse(readFileSync(new URL(path, dir), 'utf8'));
const norm = s => s.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
const mc = exam => exam.questions.filter(q => q.type === 'multiple-choice');
const signature = q => JSON.stringify([norm(q.question), q.options.map(norm).sort()]);

test('all bundled Grade 9 quiz keys, options, IDs, and totals are valid and keys are not all A', () => {
  assert.ok(exams.length >= 120);
  for (const path of exams) {
    const exam = read(path);
    assert.equal(exam.questions.length, exam.totalQuestions, path);
    assert.equal(exam.questions.reduce((sum, q) => sum + q.points, 0), exam.totalPoints, path);
    assert.equal(new Set(exam.questions.map(q => String(q.id))).size, exam.questions.length, path);
    const options = mc(exam);
    for (const q of options) {
      const label = `${path} ${q.id}`;
      assert.equal(q.options.length, 4, label);
      assert.equal(new Set(q.options.map(norm)).size, q.options.length, label);
      assert.ok(q.options.every(s => norm(s).length > 0), label);
      assert.ok(Number.isInteger(q.correctAnswer) && q.correctAnswer >= 0 && q.correctAnswer < q.options.length, label);
    }
    if (options.length > 1) assert.ok(options.some(q => q.correctAnswer !== 0), path);
  }
});

test('matching Grade 9 Science practice and assessment forms do not share multiple choice items', () => {
  for (const path of exams.filter(path => path.startsWith('science/') && path.endsWith('/practice.json'))) {
    const seen = new Set(mc(read(path)).map(signature));
    const assessment = read(path.replace('practice.json', 'assessment.json'));
    for (const q of mc(assessment)) assert.ok(!seen.has(signature(q)), `${path}: ${q.id}`);
  }
});

test('stored source indices survive shuffling; results keep the same order until a retry', () => {
  const options = ['alpha', 'beta', 'gamma', 'delta'];
  const seed = 44;
  const order = getExamChoiceOrder(options, 'One choice is correct', 'q2', seed);
  assert.notDeepEqual(order, [0, 1, 2, 3]);
  assert.deepEqual([...order].sort(), [0, 1, 2, 3]);
  for (const correctSourceIndex of [0, 1, 2, 3]) {
    const selectedDisplayIndex = order.indexOf(correctSourceIndex);
    assert.equal(order[selectedDisplayIndex], correctSourceIndex);
  }
  assert.deepEqual(getExamChoiceOrder(options, 'One choice is correct', 'q2', seed), order);
  assert.ok([43, 44, 45, 46].some(s => JSON.stringify(getExamChoiceOrder(options, 'One choice is correct', 'q2', s)) !== JSON.stringify(order)));
});

test('non-Grade 9 and position-dependent options keep authored order', () => {
  const plain = ['alpha', 'beta', 'gamma', 'delta'];
  const referenced = ['alpha', 'beta', 'Both A and B', 'None of the above'];
  const original = [0, 1, 2, 3];
  assert.deepEqual(getExamChoiceOrder(plain, 'One choice is correct', 'q2', null), original);
  assert.deepEqual(getExamChoiceOrder(referenced, 'One choice is correct', 'q2', 42), original);
  assert.deepEqual(getExamChoiceOrder(plain, 'Which claim in option A fits?', 'q2', 42), original);
});

test('Robot Cart Rescue uses the correct forces, accelerations, and assessment answer', () => {
  const path = 'science/quarter-1/topic-newtons-second-law-force-mass-acceleration/';
  const spec = read(`${path}interactives/robot-cart-rescue.json`);
  const content = readFileSync(new URL(`${path}content.md`, dir), 'utf8');
  assert.match(content, /interactives\/robot-cart-rescue\.json/);
  assert.equal(spec.widget, 'table-explorer');
  for (const row of spec.props.rows) assert.equal(row.force / row.mass, row.acceleration);
  const q = read(`${path}assessment.json`).questions.find(q => q.id === 'q1');
  assert.equal(q.options[q.correctAnswer], '9 N');
});
