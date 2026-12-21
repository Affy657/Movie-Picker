import { describe, expect, it } from 'vitest';
import { budgetChartOf, budgetToneOf, formatBudget, formatGoal } from './serviceObjectives';

describe('budgetToneOf', () => {
  it.each([
    [1, 'healthy'],
    [0.25, 'healthy'],
    [0.24, 'low'],
    [0.01, 'low'],
    [0, 'exhausted'],
  ])('reads %s of the budget left as %s', (remaining, tone) => {
    expect(budgetToneOf(remaining)).toBe(tone);
  });
});

describe('budgetChartOf', () => {
  it('draws nothing before the first measured day', () => {
    expect(budgetChartOf([null, null])).toBeNull();
  });

  it('starts full at the beginning of the first measured day', () => {
    expect(budgetChartOf([null, null, 1, 0.5])).toEqual({
      line: 'M300,0 L450,0 L600,32',
      area: 'M300,0 L450,0 L600,32 L600,64 L300,64 Z',
    });
  });

  it('keeps the line inside the chart', () => {
    expect(budgetChartOf([1.2, -0.3])?.line).toBe('M0,0 L300,0 L600,64');
  });
});

describe('formatting', () => {
  it('shows the goal with its decimal and the budget without', () => {
    expect(formatGoal(0.995, 'fr')).toBe(
      new Intl.NumberFormat('fr', { style: 'percent', maximumFractionDigits: 1 }).format(0.995)
    );
    expect(formatBudget(0.999, 'en')).toBe('99%');
    expect(formatBudget(0.004, 'en')).toBe('0%');
    expect(formatBudget(0.58, 'en')).toBe('58%');
  });
});
