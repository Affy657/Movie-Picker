import { readAgeLimit, type AgeLimit } from '@/features/events/lib/ageLimits';
import {
  safeSessionStorageGet,
  safeSessionStorageRemove,
  safeSessionStorageSet,
} from '@/shared/utils/safeStorage';
import {
  defaultTemplateFields,
  type TemplateFormFields,
} from '@/features/events/lib/eventTemplateDraft';
import type { WheelMode } from '@/features/events/types';
import type { ImposedPerson, ImposedTheme } from '@/features/events/lib/imposedTheme';
import { defaultEventStart, todayInEventZone } from '@/features/events/lib/eventStartShortcuts';

export const CREATE_EVENT_DRAFT_KEY = 'mp.create-event-draft';

export type CreateEventDraftSnapshot = {
  typedTitle: string | null;
  date: string;
  time: string;
  fields: TemplateFormFields;
  groupId: string | null;
  openedFromGroupId: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const WHEEL_MODES: ReadonlySet<unknown> = new Set<WheelMode>(['strictRandom', 'weightedByVotes']);

function pick<K extends keyof TemplateFormFields>(
  raw: Record<string, unknown>,
  fallback: TemplateFormFields,
  key: K
): TemplateFormFields[K] {
  const value = raw[key];
  return typeof value === typeof fallback[key] ? (value as TemplateFormFields[K]) : fallback[key];
}

function isYear(value: unknown): value is number | null {
  return value === null || Number.isInteger(value);
}

function isIdList(value: unknown): value is number[] {
  return Array.isArray(value) && value.every((id) => Number.isInteger(id));
}

function readImposedPerson(raw: unknown): ImposedPerson | null {
  if (!isRecord(raw)) return null;
  const { id, name, profileUrl = null, directs, movieIds, seriesIds } = raw;
  const valid =
    Number.isInteger(id) &&
    typeof name === 'string' &&
    (profileUrl === null || typeof profileUrl === 'string') &&
    typeof directs === 'boolean' &&
    isIdList(movieIds) &&
    isIdList(seriesIds);
  return valid ? { id: id as number, name, profileUrl, directs, movieIds, seriesIds } : null;
}

function readImposedTheme(raw: unknown): ImposedTheme | null {
  if (!isRecord(raw)) return null;
  const { genreIds, yearFrom = null, yearTo = null } = raw;
  if (!isIdList(genreIds) || !isYear(yearFrom) || !isYear(yearTo)) return null;
  return { genreIds, yearFrom, yearTo, person: readImposedPerson(raw.person) };
}

function readFields(raw: unknown): TemplateFormFields {
  const fields = defaultTemplateFields();
  if (!isRecord(raw)) return fields;
  return {
    themeEmoji: pick(raw, fields, 'themeEmoji'),
    themeText: pick(raw, fields, 'themeText'),
    proposalLimitEnabled: pick(raw, fields, 'proposalLimitEnabled'),
    maxProposals: pick(raw, fields, 'maxProposals'),
    participantLimitEnabled: pick(raw, fields, 'participantLimitEnabled'),
    maxParticipants: pick(raw, fields, 'maxParticipants'),
    voteLimitEnabled: pick(raw, fields, 'voteLimitEnabled'),
    maxVotes: pick(raw, fields, 'maxVotes'),
    wheelMode: WHEEL_MODES.has(raw.wheelMode) ? (raw.wheelMode as WheelMode) : fields.wheelMode,
    richSharePreview: pick(raw, fields, 'richSharePreview'),
    allowSeries: pick(raw, fields, 'allowSeries'),
    anonymousProposals: pick(raw, fields, 'anonymousProposals'),
    letterboxdRatings: pick(raw, fields, 'letterboxdRatings'),
    maxAgeRating:
      readAgeLimit(raw.maxAgeRating) ?? ageLimitOfHiddenAdultTitles(raw.hideAdultTitles),
    imposedTheme: readImposedTheme(raw.imposedTheme),
    winnerCount: pick(raw, fields, 'winnerCount'),
  };
}

const NO_ADULT_TITLES: AgeLimit = 16;

function ageLimitOfHiddenAdultTitles(hideAdultTitles: unknown): AgeLimit | null {
  return hideAdultTitles === true ? NO_ADULT_TITLES : null;
}

function stringOrNull(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

export function readCreateEventDraft(): CreateEventDraftSnapshot | null {
  const stored = safeSessionStorageGet(CREATE_EVENT_DRAFT_KEY);
  if (!stored) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(stored);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || typeof parsed.date !== 'string' || typeof parsed.time !== 'string') {
    return null;
  }
  return {
    typedTitle: stringOrNull(parsed.typedTitle),
    date: parsed.date,
    time: parsed.time,
    fields: readFields(parsed.fields),
    groupId: stringOrNull(parsed.groupId),
    openedFromGroupId: stringOrNull(parsed.openedFromGroupId),
  };
}

export function startingCreateEventDraft(
  saved: CreateEventDraftSnapshot | null,
  reusesANight: boolean,
  presetGroupId: string | null,
  nowMs: number
): CreateEventDraftSnapshot {
  const start = defaultEventStart(nowMs);
  if (!saved) {
    return {
      ...start,
      typedTitle: null,
      fields: defaultTemplateFields(),
      groupId: presetGroupId,
      openedFromGroupId: presetGroupId,
    };
  }
  const dateGone = saved.date < todayInEventZone(nowMs);
  return {
    ...saved,
    ...(dateGone ? start : {}),
    fields: reusesANight ? defaultTemplateFields() : saved.fields,
    groupId: saved.openedFromGroupId === presetGroupId ? saved.groupId : presetGroupId,
    openedFromGroupId: presetGroupId,
  };
}

export function startingDraftFromPoll(
  slot: { title: string | null; date: string; time: string },
  presetGroupId: string | null,
  nowMs: number
): CreateEventDraftSnapshot {
  return {
    ...startingCreateEventDraft(null, false, presetGroupId, nowMs),
    typedTitle: slot.title,
    date: slot.date,
    time: slot.time,
  };
}

export function saveCreateEventDraft(draft: CreateEventDraftSnapshot): void {
  safeSessionStorageSet(CREATE_EVENT_DRAFT_KEY, JSON.stringify(draft));
}

export function forgetCreateEventDraft(): void {
  safeSessionStorageRemove(CREATE_EVENT_DRAFT_KEY);
}
