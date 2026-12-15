import { create } from 'zustand';

export const defaultLessonListFilters = {
  search: '',
  grade: 'all',
  subject: 'all',
  quarter: 'all',
  status: 'all',
};

type LessonListFilters = typeof defaultLessonListFilters;

interface LessonListFilterState {
  byScope: Record<string, LessonListFilters>;
  update: (scope: string, changes: Partial<LessonListFilters>) => void;
  clear: (scope: string) => void;
}

export const useLessonListFilterStore = create<LessonListFilterState>((set) => ({
  byScope: {},
  update: (scope, changes) => set(({ byScope }) => ({
    byScope: {
      ...byScope,
      [scope]: { ...(byScope[scope] ?? defaultLessonListFilters), ...changes },
    },
  })),
  clear: (scope) => set(({ byScope }) => {
    const next = { ...byScope };
    delete next[scope];
    return { byScope: next };
  }),
}));
