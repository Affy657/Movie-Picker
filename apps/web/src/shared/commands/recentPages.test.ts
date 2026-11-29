import { afterEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import {
  forgetRecentPages,
  readRecentPages,
  recordRecentPage,
  useRecentPages,
  useRecordRecentPage,
  type RecentPage,
} from './recentPages';

const page = (to: string, label = to): RecentPage => ({ to, label, kind: 'list' });

describe('recent pages', () => {
  afterEach(() => forgetRecentPages());

  it('keeps the last page opened first, once', () => {
    recordRecentPage(page('/a'));
    recordRecentPage(page('/b'));
    recordRecentPage(page('/a', 'A renamed'));

    expect(readRecentPages()).toEqual([page('/a', 'A renamed'), page('/b')]);
  });

  it('keeps the five most recent pages', () => {
    for (const to of ['/1', '/2', '/3', '/4', '/5', '/6']) recordRecentPage(page(to));

    expect(readRecentPages().map((recent) => recent.to)).toEqual(['/6', '/5', '/4', '/3', '/2']);
  });

  it('forgets every page', () => {
    recordRecentPage(page('/a'));

    forgetRecentPages();

    expect(readRecentPages()).toEqual([]);
  });

  it('reads damaged storage as no page', () => {
    localStorage.setItem('mp.recent-pages', '{"not":"a list"}');
    expect(readRecentPages()).toEqual([]);

    localStorage.setItem('mp.recent-pages', '[{"to":42}]');
    expect(readRecentPages()).toEqual([]);
  });

  it('updates the pages read by a component when one is opened', () => {
    const { result } = renderHook(() => useRecentPages());
    expect(result.current).toEqual([]);

    act(() => recordRecentPage(page('/a')));

    expect(result.current).toEqual([page('/a')]);
  });

  it('records the page a component shows, once it is known', () => {
    const { rerender } = renderHook(({ shown }) => useRecordRecentPage(shown), {
      initialProps: { shown: null as RecentPage | null },
    });
    expect(readRecentPages()).toEqual([]);

    rerender({ shown: page('/a', 'Ma liste') });

    expect(readRecentPages()).toEqual([page('/a', 'Ma liste')]);
  });
});
