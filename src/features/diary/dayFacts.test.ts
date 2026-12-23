import { describe, expect, it } from 'vitest';
import { formatFacts } from './dayFacts';

describe('the day in one line', () => {
  it('lists what was done, tracked and counted', () => {
    expect(
      formatFacts({
        finished: 4,
        trackedMin: 200,
        counters: [
          { title: 'Leetcode', count: 3, target: 3, unit: 'problems' },
          { title: 'Apply to jobs', count: 4, target: 10, unit: 'applications' },
          { title: 'Untouched', count: 0, target: 5, unit: 'pages' },
        ],
      }),
    ).toBe('Finished 4 tasks · 3:20 tracked · Leetcode 3/3 problems · Apply to jobs 4/10 applications');
  });
  it('is empty on a day with nothing recorded', () => {
    expect(formatFacts({ finished: 0, trackedMin: 0, counters: [] })).toBe('');
    expect(formatFacts({ finished: 1, trackedMin: 0, counters: [] })).toBe('Finished 1 task');
  });
});
