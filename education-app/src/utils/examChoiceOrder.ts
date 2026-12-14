const positionReference = /\b(?:(?:all|none|both|any|either|neither)\s+(?:of\s+)?(?:the\s+)?(?:above|below|previous|following)|(?:options?|choices?|answers?)\s+[A-D1-4]\b|[A-D]\s*(?:and|or|&)\s*[A-D]\b|(?:first|second|third|fourth|last)\s+(?:option|choice|answer))\b/i;

// Only presentation changes. The radio value, grading, and stored answer stay
// keyed to the original option index, including for an uploaded quiz.
export function getExamChoiceOrder(options: readonly string[], question: string, questionId: string, seed: number | null) {
  const order = options.map((_, index) => index);
  if (seed === null || [question, ...options].some(text => positionReference.test(text) || /\x60\x60\x60interactive|<\s*(?:ol|table)\b/i.test(text))) {
    return order;
  }

  let state = (seed ^ 2166136261) >>> 0;
  for (const char of questionId) state = Math.imul(state ^ char.charCodeAt(0), 16777619) >>> 0;
  for (let i = order.length - 1; i > 0; i -= 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const j = Math.floor((state / 2 ** 32) * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}
