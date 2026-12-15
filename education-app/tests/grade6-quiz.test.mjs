import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { isAnswerCorrect } from '../src/utils/answerChecker.ts';
import { getExamChoiceOrder } from '../src/utils/examChoiceOrder.ts';

const base = new URL('../public/content/grade-6/math/', import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path, base), 'utf8'));

test('fallback accepts either square-unit notation without accepting other dimensions', () => {
  const practice = read('quarter-4/topic-geometry-lesson-2/practice.json');
  const q = practice.questions.find(q => q.id === 'q5');
  for (const a of ['12.56 cm²', '12.56 cm^2', '12.56 square centimeters']) assert.ok(isAnswerCorrect(q, a), a);
  for (const a of ['13.56 cm²', '12.56 cm³', '12.56 m²', '12.56']) assert.ok(!isAnswerCorrect(q, a), a);
  assert.ok(isAnswerCorrect({ type: 'fill-in', correctAnswer: '8 cm^3' }, '8 cm³'));
});

test('42 Grade 6 quiz files retain valid keys, question IDs, and points, with no all-A forms', () => {
  const paths = readdirSync(base, { recursive: true }).filter(p => /\/(practice|assessment)\.json$/.test(p));
  assert.ok(paths.length >= 42);
  for (const path of paths) {
    const exam = read(path);
    const mc = exam.questions.filter(q => q.type === 'multiple-choice');
    assert.equal(exam.questions.length, exam.totalQuestions, path);
    assert.equal(exam.questions.reduce((t, q) => t + q.points, 0), exam.totalPoints, path);
    assert.equal(new Set(exam.questions.map(q => q.id)).size, exam.questions.length, path);
    if (mc.length > 1) assert.ok(mc.some(q => q.correctAnswer !== 0), path);
    for (const q of mc) {
      assert.ok(Number.isInteger(q.correctAnswer) && q.correctAnswer >= 0 && q.correctAnswer < q.options.length, path);
      assert.equal(new Set(q.options.map(s => s.normalize('NFKC').trim().toLowerCase())).size, q.options.length, path);
      for (const i of getExamChoiceOrder(q.options, q.question, q.id, 44)) {
        assert.equal(isAnswerCorrect(q, i), i === q.correctAnswer, path);
      }
    }
  }
});

test('Tile Shop Challenge loads a referenced widget and its figures agree with the floor and budget', () => {
  const dir = 'quarter-4/topic-geometry-lesson-10/';
  const path = 'interactives/tile-shop-challenge.json';
  const content = readFileSync(new URL(dir + 'content.md', base), 'utf8');
  assert.ok(content.includes(path));
  const widget = read(dir + path);
  const floorArea = 6 * 4 + 0.5 * 3.14 * 2 ** 2;
  const outsideEdge = 6 * 2 + 4 + 3.14 * 2;
  const trim = Math.ceil(outsideEdge / 2) * 80;
  const carts = [Math.ceil(floorArea / 4) * 420 + trim, Math.ceil(floorArea / 6) * 620 + trim];
  assert.deepEqual(carts, [4320, 4680]);
  assert.equal(widget.widget, 'step-reveal');
  assert.match(widget.props.steps[0].title, /Try both carts/);
  assert.doesNotMatch(widget.props.steps[0].content, /30\.28|4,320|4,680/);
  assert.match(widget.props.steps.find(step => step.title === 'Compare the two carts').content, /₱4,320.*₱4,680/);
  assert.match(widget.props.steps.find(step => step.title === 'Explain the tradeoff').content, /₱180 left/);
});
