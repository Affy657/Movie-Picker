import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchApi } from '@/shared/api/client';
import { fetchPersonCredits, searchPeople } from '@/features/events/api/peopleApi';

vi.mock('@/shared/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/api/client')>()),
  fetchApi: vi.fn(),
}));

const mockFetchApi = vi.mocked(fetchApi);

beforeEach(() => {
  mockFetchApi.mockReset();
});

describe('searchPeople', () => {
  it('asks for the trimmed name and lists the people found', async () => {
    mockFetchApi.mockResolvedValue({
      people: [
        {
          id: 11770,
          name: 'John Carpenter',
          profileUrl: null,
          directs: true,
          knownFor: 'Halloween',
        },
      ],
    });

    const people = await searchPeople('  carpen ');

    expect(mockFetchApi.mock.calls[0]?.[0]).toBe('/people/search?q=carpen');
    expect(people).toEqual([
      { id: 11770, name: 'John Carpenter', profileUrl: null, directs: true, knownFor: 'Halloween' },
    ]);
  });

  it('reads a missing list as nobody', async () => {
    mockFetchApi.mockResolvedValue({});

    expect(await searchPeople('carpen')).toEqual([]);
  });
});

describe('fetchPersonCredits', () => {
  it('reads the filmography of a person', async () => {
    mockFetchApi.mockResolvedValue({
      person: { id: 11770, name: 'John Carpenter', profileUrl: null, directs: true },
      credits: [{ id: 1091, mediaType: 'movie', title: 'The Thing', year: '1982', genreIds: [27] }],
    });

    const credits = await fetchPersonCredits(11770);

    expect(mockFetchApi.mock.calls[0]?.[0]).toBe('/people/11770/credits');
    expect(credits.person.name).toBe('John Carpenter');
    expect(credits.credits.map((credit) => credit.title)).toEqual(['The Thing']);
  });
});
