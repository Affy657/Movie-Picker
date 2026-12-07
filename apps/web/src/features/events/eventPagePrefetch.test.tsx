import { afterEach, describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { createTestQueryClient } from '@/test-utils/queryWrapper';
import { queryKeys } from '@/shared/hooks/queryKeys';
import { setStoredParticipant } from '@/shared/utils/eventIdentityStorage';
import { useEventPagePrefetch } from '@/features/events/eventPagePrefetch';

function Probe() {
  useEventPagePrefetch();
  return null;
}

function renderAt(path: string) {
  const client = createTestQueryClient();
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Probe />
      </MemoryRouter>
    </QueryClientProvider>
  );
  return client;
}

describe('useEventPagePrefetch', () => {
  afterEach(() => {
    sessionStorage.clear();
    onlineManager.setOnline(true);
  });

  it('starts the night and its movies under the keys the page reads, before the page chunk arrives', () => {
    const client = renderAt('/e/movie-night');

    expect(client.getQueryState(queryKeys.event.detail('movie-night'))?.fetchStatus).toBe(
      'fetching'
    );
    expect(client.getQueryState(queryKeys.movies.listFor('movie-night', null))?.fetchStatus).toBe(
      'fetching'
    );
  });

  it('asks for the movies as the participant this tab already joined as', () => {
    setStoredParticipant('movie-night', 'participant-1', 'Alice');

    const client = renderAt('/e/movie-night');

    expect(
      client.getQueryState(queryKeys.movies.listFor('movie-night', 'participant-1'))?.fetchStatus
    ).toBe('fetching');
  });

  it('leaves the offline copy to the page when the device is offline', () => {
    onlineManager.setOnline(false);

    const client = renderAt('/e/movie-night');

    expect(client.getQueryCache().getAll()).toHaveLength(0);
  });

  it('does nothing on another page', () => {
    const client = renderAt('/watchlist');

    expect(client.getQueryCache().getAll()).toHaveLength(0);
  });
});
