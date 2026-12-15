import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { isAnswerCorrect } from '../src/utils/answerChecker.ts';
import { getExamChoiceOrder } from '../src/utils/examChoiceOrder.ts';

const root = new URL('../public/content/grade-6/science/quarter-4/', import.meta.url);
const loader = readFileSync(new URL('../src/services/contentLoader.ts', import.meta.url), 'utf8');
const lessonFolders = readdirSync(root, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name);
const text = (slug, file) => readFileSync(new URL(slug + '/' + file, root), 'utf8');
const json = (slug, file) => JSON.parse(text(slug, file));

test('registers and resolves ten Grade 6 Science lessons with complete package assets', () => {
  const catalog = [...loader.matchAll(/grade: 6,\s*subject: 'science',\s*quarter: 4,\s*topicName: '([^']+)',\s*displayName: 'Science - Lesson (\d+):/g)];
  assert.deepEqual(catalog.map(match => Number(match[2])), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(catalog.map(match => match[1]).sort(), lessonFolders.sort());
  const widgets = [];
  for (const slug of lessonFolders) {
    const metadata = json(slug, 'metadata.json');
    assert.equal(metadata.id, 'grade-6-science-q4-' + slug);
    assert.deepEqual([metadata.grade, metadata.subject, metadata.quarter], [6, 'science', 4]);
    assert.ok(metadata.learningObjectives.length >= 3, slug);
    const lesson = text(slug, metadata.resources.contentFile);
    assert.ok(lesson.startsWith('# ' + metadata.topicName + '\n'), slug);
    assert.ok(lesson.includes('[!GOAL]') && lesson.includes('[!CHECK]'), slug);
    assert.ok(metadata.resources.images.length >= 1);
    assert.ok(lesson.split(/\s+/g).length > 500, slug);
    assert.match(lesson, /## (?:Try it|Investigate|Model it|Read a sample)/);
    assert.ok(lesson.includes('> [!EXAMPLE]') && lesson.includes('## What to remember'), slug);
    for (const path of metadata.resources.images) {
      assert.ok(lesson.includes('](' + path + ')'), path);
      assert.match(text(slug, path), /<svg[\s>]/);
      assert.match(text(slug, path), /<title[^>]*>[^<]+<\/title>/);
      assert.match(text(slug, path), /<desc[^>]*>[^<]+<\/desc>/);
    }
    for (const [, entry] of lesson.matchAll(/```interactive\n([^\n]+)\n```/g)) {
      const { spec } = JSON.parse(entry);
      const widget = json(slug, spec);
      widgets.push(widget.widget);
      assert.ok(widget.title && widget.fallback.markdown, spec);
      if (widget.widget === 'sandbox-host') {
        assert.equal(widget.runtime, 'sandbox-local', spec);
        assert.match(widget.props.htmlPath, /^\.\.\/miniapps\/[a-z]+\.html$/);
        const html = text(slug, widget.props.htmlPath.slice(3));
        assert.match(html, /aria-live="polite"/);
        assert.match(html, /msg\('ready'\)/);
        assert.ok(!/<script[^>]+src=|<iframe|fetch\(|XMLHttpRequest/.test(html), spec);
      } else {
        assert.equal(widget.runtime, 'native', spec);
        if (widget.widget === 'step-reveal') assert.equal(widget.props.steps.length, 4, spec);
        else {
          assert.equal(widget.widget, 'table-explorer');
          for (const row of widget.props.rows) assert.deepEqual(Object.keys(row), widget.props.columns.map(column => column.key));
          assert.deepEqual(widget.props.rows.map(row => [row.month,row.west,row.east]), [
            ['January',40,300], ['April',35,135], ['July',280,160], ['October',190,245]
          ]);
        }
      }
    }
  }
  assert.deepEqual(widgets.sort(), ['sandbox-host','sandbox-host','step-reveal','step-reveal','step-reveal','table-explorer']);
});

test('all 20 exam banks have unique prompts, balanced choices, correct keys and feedback', () => {
  const prompts = new Set();
  for (const slug of lessonFolders) {
    const { id, resources } = json(slug, 'metadata.json');
    for (const [kind, path, size] of [['practice', resources.practiceExam, 8], ['assessment', resources.assessmentExam, 12]]) {
      const exam = json(slug, path);
      assert.equal(exam.examType, kind);
      assert.equal(exam.examId, id + '-' + kind);
      assert.equal(exam.questions.length, size);
      assert.equal(exam.totalQuestions, size);
      assert.equal(exam.totalPoints, exam.questions.reduce((sum, question) => sum + question.points, 0));
      assert.equal(exam.passingScore, 70);
      const keyCounts = [0, 0, 0, 0];
      for (const [i, q] of exam.questions.entries()) {
        assert.equal(q.id, 'q' + (i + 1));
        assert.ok(q.explanation.trim().length > 15 && q.points === 1);
        assert.ok(!prompts.has(q.question), q.question);
        prompts.add(q.question);
        if (q.type === 'multiple-choice') {
          assert.equal(q.options.length, 4);
          assert.equal(new Set(q.options.map(value => value.normalize('NFKC').trim().toLowerCase())).size, 4);
          assert.ok(Number.isInteger(q.correctAnswer) && q.correctAnswer >= 0 && q.correctAnswer <= 3);
          keyCounts[q.correctAnswer] += 1;
          const order = getExamChoiceOrder(q.options, q.question, q.id, 44);
          assert.deepEqual([...order].sort(), [0, 1, 2, 3]);
          for (const option of order) assert.equal(isAnswerCorrect(q, option), option === q.correctAnswer);
        } else {
          assert.equal(q.type, 'true-false');
          assert.ok(['true', 'false'].includes(q.correctAnswer));
          for (const input of ['true', 'false']) assert.equal(isAnswerCorrect(q, input), input === q.correctAnswer);
        }
      }
      assert.ok(Math.min(...keyCounts) > 0);
      assert.ok(Math.max(...keyCounts) - Math.min(...keyCounts) <= 1);
    }
  }
  assert.equal(prompts.size, 200);
});

