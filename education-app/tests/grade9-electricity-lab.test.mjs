import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { isAnswerCorrect } from '../src/utils/answerChecker.ts';

const base = new URL('../public/content/grade-9/science/quarter-1/topic-current-voltage-resistance/', import.meta.url);
const text = path => readFileSync(new URL(path, base), 'utf8');
const json = path => JSON.parse(text(path));

test('the lesson links all five illustrations, the sandbox, and an offline data table', () => {
  const m = json('metadata.json');
  const lesson = text(m.resources.contentFile);
  assert.equal(m.id, 'grade-9-science-q1-topic-current-voltage-resistance');
  assert.ok(m.estimatedDuration >= 60);
  assert.equal(m.resources.images.length, 5);
  assert.deepEqual([...lesson.matchAll(/^!\[[^\]]+\]\(\.\/([^)]*)\)/gm)].map(match => match[1]), m.resources.images);
  for (const img of m.resources.images) {
    assert.ok(lesson.includes(img));
    assert.match(text(img), /role="img"/);
  }
  const embed = JSON.parse(lesson.match(/```interactive\n([^\n]+)\n```/)[1]);
  const spec = json(embed.spec);
  assert.equal(spec.runtime, 'sandbox-local');
  assert.equal(spec.widget, 'sandbox-host');
  assert.match(spec.fallback.markdown, /30 mA[\s\S]*60 mA[\s\S]*Open \| 0 mA/);
  assert.match(text('interactives/' + spec.props.htmlPath), /id="switch"/);
});

test('virtual lab responds to voltage, resistance, opening, zero, and reset', () => {
  const entries = new Map();
  const get = id => {
    if (!entries.has(id)) entries.set(id, {
      handlers: {}, attributes: {},
      addEventListener(event, handler) { this.handlers[event] = handler; },
      setAttribute(key, value) { this.attributes[key] = value; },
    });
    return entries.get(id);
  };
  get('voltage').value = '3';
  get('resistance').value = '100';
  const script = text('miniapps/ohms-law-lab.html').match(/<script>([\s\S]*?)<\/script>/)[1];
  runInNewContext(script, { document: { getElementById: get } });
  const current = () => get('milliamps').textContent;
  const change = (id, v) => { get(id).value = v; get(id).handlers.input(); };
  const click = id => get(id).handlers.click();
  assert.equal(current(), '30.0 mA');
  change('voltage', '6');
  assert.equal(current(), '60.0 mA');
  change('resistance', '200');
  assert.equal(current(), '30.0 mA');
  click('switch');
  assert.equal(current(), '0.0 mA');
  assert.match(get('calculation').textContent, /still 6\.0 V/);
  assert.equal(get('arrows').attributes.visibility, 'hidden');
  click('switch');
  change('voltage', '0');
  assert.equal(current(), '0.0 mA');
  assert.equal(get('arrows').attributes.visibility, 'hidden');
  click('reset');
  assert.equal(current(), '30.0 mA');
  assert.equal(get('arrows').attributes.visibility, 'visible');
});

test('both electricity question banks stay on topic and use distinct explained items', () => {
  const seen = new Set();
  for (const [bank, count] of [['practice', 8], ['assessment', 12]]) {
    const exam = json(bank + '.json');
    assert.equal(exam.questions.length, count);
    const positions = new Set();
    for (const q of exam.questions) {
      assert.ok(!seen.has(q.question));
      seen.add(q.question);
      assert.doesNotMatch(q.question, /net force|forces are combined|vector|size and direction/i);
      assert.ok(q.explanation.trim().length >= 12);
      if (q.type === 'multiple-choice') {
        positions.add(q.correctAnswer);
        q.options.forEach((_, i) => assert.equal(isAnswerCorrect(q, i), i === q.correctAnswer));
      } else {
        assert.equal(q.type, 'true-false');
        assert.ok(isAnswerCorrect(q, q.correctAnswer));
      }
    }
    assert.deepEqual([...positions].sort(), [0, 1, 2, 3]);
  }
});
