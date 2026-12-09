import { describe, expect, it } from 'vitest';
import eventScheduleSource from '../../../../../api-dotnet/MoviePicker.Api/Domain/EventSchedule.cs?raw';
import imposedThemeSource from '../../../../../api-dotnet/MoviePicker.Api/Domain/Entities/ImposedTheme.cs?raw';
import eventSource from '../../../../../api-dotnet/MoviePicker.Api/Domain/Entities/Event.cs?raw';
import eventTemplateSource from '../../../../../api-dotnet/MoviePicker.Api/Domain/Entities/EventTemplate.cs?raw';
import ageRatingSource from '../../../../../api-dotnet/MoviePicker.Api/Domain/ContentWarnings/AgeRating.cs?raw';
import { AGE_LIMITS } from '@/features/events/lib/ageLimits';
import {
  AUTO_CLOSE_DELAY_MS,
  MAX_YEARS_AHEAD,
  PENDING_DELAY_MS,
} from '@/features/events/lib/createEventValidation';
import {
  IMPOSABLE_GENRE_IDS,
  IMPOSED_THEME_EARLIEST_YEAR,
  IMPOSED_THEME_LATEST_YEAR,
  MAX_IMPOSED_GENRES,
} from '@/features/events/lib/imposedTheme';
import {
  MAX_EVENT_TEMPLATE_NAME_LENGTH,
  MAX_EVENT_TEMPLATES,
  MAX_WINNERS_PER_EVENT,
} from '@/features/events/types';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

function intConstant(source: string, name: string): number {
  const match = new RegExp(String.raw`const int ${name} = (\d+);`).exec(source);
  if (!match) throw new Error(`const int ${name} not found`);
  return Number(match[1]);
}

function timeSpan(source: string, name: string, unit: 'Hours' | 'Days'): number {
  const match = new RegExp(String.raw`${name} = TimeSpan\.From${unit}\((\d+)\)`).exec(source);
  if (!match) throw new Error(`TimeSpan ${name} not found`);
  return Number(match[1]) * (unit === 'Hours' ? HOUR_MS : DAY_MS);
}

function intSet(source: string, name: string): number[] {
  const match = new RegExp(String.raw`${name} = new HashSet<int>\s*\{([^}]*)\}`).exec(source);
  if (!match) throw new Error(`HashSet ${name} not found`);
  return match[1]!.split(',').map((id) => Number(id.trim()));
}

function intList(source: string, name: string): number[] {
  const match = new RegExp(String.raw`${name} \{ get; \} = \[([^\]]*)\]`).exec(source);
  if (!match) throw new Error(`list ${name} not found`);
  return match[1]!.split(',').map((value) => Number(value.trim()));
}

const sorted = (ids: readonly number[]) => [...ids].sort((a, b) => a - b);

describe('business rules the web app checks before the API', () => {
  it.each([
    [
      'how far ahead a night can start',
      MAX_YEARS_AHEAD,
      intConstant(eventScheduleSource, 'MaxYearsAhead'),
    ],
    [
      'how many genres a host can impose',
      MAX_IMPOSED_GENRES,
      intConstant(imposedThemeSource, 'MaxGenres'),
    ],
    [
      'the earliest year of an imposed period',
      IMPOSED_THEME_EARLIEST_YEAR,
      intConstant(imposedThemeSource, 'EarliestYear'),
    ],
    [
      'the latest year of an imposed period',
      IMPOSED_THEME_LATEST_YEAR,
      intConstant(imposedThemeSource, 'LatestYear'),
    ],
    [
      'how many winners a night can draw',
      MAX_WINNERS_PER_EVENT,
      intConstant(eventSource, 'WinnerCountCap'),
    ],
    [
      'how many templates an account keeps',
      MAX_EVENT_TEMPLATES,
      intConstant(eventTemplateSource, 'MaxPerUser'),
    ],
    [
      'how long a template name can be',
      MAX_EVENT_TEMPLATE_NAME_LENGTH,
      intConstant(eventTemplateSource, 'MaxNameLength'),
    ],
    [
      'how long a night waits before it starts',
      PENDING_DELAY_MS,
      timeSpan(eventScheduleSource, 'PendingDelay', 'Hours'),
    ],
    [
      'how long a started night stays open',
      AUTO_CLOSE_DELAY_MS,
      timeSpan(eventScheduleSource, 'AutoCloseDelay', 'Days'),
    ],
  ])('agrees with the API on %s', (_rule, web, api) => {
    expect(web).toBe(api);
  });

  it('offers exactly the film genres the API accepts as an imposed theme', () => {
    expect(sorted(IMPOSABLE_GENRE_IDS)).toEqual(sorted(intSet(imposedThemeSource, 'FilmGenreIds')));
  });

  it('offers exactly the age limits the API accepts, strictest last', () => {
    expect([...AGE_LIMITS]).toEqual(intList(ageRatingSource, 'HostLimits'));
  });
});
