import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaultLessonListFilters, useLessonListFilterStore } from '../src/stores/lessonListFilterStore.ts';

test('search and all four filters remain available after leaving the lesson list', () => {
  const scope = 'synthetic-viewer-and-learner';
  const settings = { grade: 'grade-6', subject: 'science', quarter: '1', status: 'not-started', search: 'Separating Mixtures' };
  const store = useLessonListFilterStore;
  store.getState().update(scope, { grade: settings.grade, quarter: settings.quarter });
  store.getState().update(scope, { subject: settings.subject, status: settings.status });
  store.getState().update(scope, { search: settings.search });
  assert.deepEqual(store.getState().byScope[scope], settings);
  store.getState().clear(scope);
});

test('changing or clearing filters for one learner leaves another learner alone', () => {
  const store = useLessonListFilterStore;
  const parent = 'synthetic-viewer';
  const a = JSON.stringify([parent, 'A']);
  const b = JSON.stringify([parent, 'B']);
  store.getState().update(a, { grade: 'grade-6', search: 'Mixtures' });
  store.getState().update(b, { grade: 'grade-9', subject: 'math' });
  store.getState().clear(a);
  assert.deepEqual(store.getState().byScope[a] ?? defaultLessonListFilters, {
    grade: 'all', subject: 'all', quarter: 'all', status: 'all', search: '',
  });
  assert.deepEqual(store.getState().byScope[b], { ...defaultLessonListFilters, grade: 'grade-9', subject: 'math' });
  store.getState().clear(b);
});
