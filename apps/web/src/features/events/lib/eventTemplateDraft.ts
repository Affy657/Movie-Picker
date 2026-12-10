import { parseTheme } from '@/features/events/components/ThemeField';
import {
  imposedThemeOf,
  imposedThemeRequest,
  isSameImposedTheme,
  type ImposedTheme,
} from '@/features/events/lib/imposedTheme';
import {
  DEFAULT_PARTICIPANT_LIMIT,
  DEFAULT_PROPOSAL_LIMIT,
  DEFAULT_VOTE_LIMIT,
  MAX_EVENT_TEMPLATE_NAME_LENGTH,
  MAX_WINNERS_PER_EVENT,
  DEFAULT_EVENT_CONFIG,
  type EventConfigData,
  type EventConfigPatchPayload,
  type EventTemplateData,
  type WheelMode,
} from '@/features/events/types';

export interface TemplateConfigDraft {
  theme: string | null;
  maxProposalsPerParticipant: number | null;
  maxParticipants: number | null;
  maxVotesPerParticipant: number | null;
  wheelMode: WheelMode;
  richSharePreview: boolean;
  allowSeries: boolean;
  anonymousProposals: boolean;
  letterboxdRatings: boolean;
  maxAgeRating: number | null;
  imposedTheme: ImposedTheme | null;
  winnerCount: number;
}

export type ApplicableConfig = Pick<
  EventConfigData,
  | 'theme'
  | 'maxProposalsPerParticipant'
  | 'maxParticipants'
  | 'maxVotesPerParticipant'
  | 'wheelMode'
  | 'richSharePreview'
  | 'allowSeries'
  | 'anonymousProposals'
  | 'letterboxdRatings'
  | 'maxAgeRating'
  | 'imposedTheme'
  | 'winnerCount'
>;

export interface TemplateFormFields {
  themeEmoji: string;
  themeText: string;
  proposalLimitEnabled: boolean;
  maxProposals: string;
  participantLimitEnabled: boolean;
  maxParticipants: string;
  voteLimitEnabled: boolean;
  maxVotes: string;
  wheelMode: WheelMode;
  richSharePreview: boolean;
  allowSeries: boolean;
  anonymousProposals: boolean;
  letterboxdRatings: boolean;
  maxAgeRating: number | null;
  imposedTheme: ImposedTheme | null;
  winnerCount: string;
}

function parseLimit(raw: string): number | null {
  const value = Number(raw.trim());
  if (!Number.isInteger(value) || value <= 0) return null;
  return value;
}

export function positiveLimit(value: number | null | undefined): number | null {
  return value != null && value > 0 ? value : null;
}

function draftLimit(enabled: boolean, raw: string, fallback: number): number | null {
  if (!enabled) return null;
  return parseLimit(raw) ?? fallback;
}

function parseWinnerCount(raw: string): number {
  const value = Number(raw.trim());
  if (!Number.isInteger(value) || value < 1 || value > MAX_WINNERS_PER_EVENT)
    return DEFAULT_EVENT_CONFIG.winnerCount;
  return value;
}

export function buildTemplateDraft(fields: TemplateFormFields): TemplateConfigDraft {
  const theme = [fields.themeEmoji.trim(), fields.themeText.trim()].filter(Boolean).join(' ');
  return {
    theme: theme.length > 0 ? theme : null,
    maxProposalsPerParticipant: draftLimit(
      fields.proposalLimitEnabled,
      fields.maxProposals,
      DEFAULT_PROPOSAL_LIMIT
    ),
    maxParticipants: draftLimit(
      fields.participantLimitEnabled,
      fields.maxParticipants,
      DEFAULT_PARTICIPANT_LIMIT
    ),
    maxVotesPerParticipant: fields.voteLimitEnabled
      ? (parseLimit(fields.maxVotes) ?? DEFAULT_VOTE_LIMIT)
      : null,
    wheelMode: fields.wheelMode,
    richSharePreview: fields.richSharePreview,
    allowSeries: fields.allowSeries,
    anonymousProposals: fields.anonymousProposals,
    letterboxdRatings: fields.letterboxdRatings,
    maxAgeRating: fields.maxAgeRating,
    imposedTheme: fields.imposedTheme,
    winnerCount: parseWinnerCount(fields.winnerCount),
  };
}

export function configToFields(config: ApplicableConfig): TemplateFormFields {
  const theme = parseTheme(config.theme);
  const maxProposals = positiveLimit(config.maxProposalsPerParticipant);
  const maxParticipants = positiveLimit(config.maxParticipants);
  return {
    themeEmoji: theme.emoji,
    themeText: theme.text,
    proposalLimitEnabled: maxProposals !== null,
    maxProposals: String(maxProposals ?? DEFAULT_PROPOSAL_LIMIT),
    participantLimitEnabled: maxParticipants !== null,
    maxParticipants: String(maxParticipants ?? DEFAULT_PARTICIPANT_LIMIT),
    voteLimitEnabled: config.maxVotesPerParticipant != null,
    maxVotes: String(config.maxVotesPerParticipant ?? DEFAULT_VOTE_LIMIT),
    wheelMode: config.wheelMode,
    richSharePreview: config.richSharePreview ?? true,
    allowSeries: config.allowSeries ?? false,
    anonymousProposals: config.anonymousProposals ?? false,
    letterboxdRatings: config.letterboxdRatings ?? false,
    maxAgeRating: config.maxAgeRating ?? null,
    imposedTheme: imposedThemeOf(config),
    winnerCount: String(config.winnerCount),
  };
}

export function defaultTemplateFields(): TemplateFormFields {
  return configToFields(DEFAULT_EVENT_CONFIG);
}

export function isDefaultTemplateDraft(draft: TemplateConfigDraft): boolean {
  return isSameTemplateConfig(draft, buildTemplateDraft(defaultTemplateFields()));
}

export function draftToConfigPatch(draft: TemplateConfigDraft): EventConfigPatchPayload {
  return {
    theme: draft.theme ?? '',
    maxProposalsPerParticipant: draft.maxProposalsPerParticipant ?? 0,
    maxParticipants: draft.maxParticipants ?? 0,
    maxVotesPerParticipant: draft.maxVotesPerParticipant ?? 0,
    wheelMode: draft.wheelMode,
    richSharePreview: draft.richSharePreview,
    allowSeries: draft.allowSeries,
    anonymousProposals: draft.anonymousProposals,
    letterboxdRatings: draft.letterboxdRatings,
    ...(draft.maxAgeRating === null
      ? { clearMaxAgeRating: true }
      : { maxAgeRating: draft.maxAgeRating }),
    imposedTheme: imposedThemeRequest(draft.imposedTheme),
    winnerCount: draft.winnerCount,
  };
}

export function templateToDraft(template: EventTemplateData): TemplateConfigDraft {
  return {
    theme: template.theme,
    maxProposalsPerParticipant: template.maxProposalsPerParticipant,
    maxParticipants: template.maxParticipants,
    maxVotesPerParticipant: template.maxVotesPerParticipant ?? null,
    wheelMode: template.wheelMode,
    richSharePreview: template.richSharePreview,
    allowSeries: template.allowSeries,
    anonymousProposals: template.anonymousProposals,
    letterboxdRatings: template.letterboxdRatings,
    maxAgeRating: template.maxAgeRating,
    imposedTheme: imposedThemeOf(template),
    winnerCount: template.winnerCount,
  };
}

export function isSameTemplateConfig(a: TemplateConfigDraft, b: TemplateConfigDraft): boolean {
  return (
    a.theme === b.theme &&
    a.maxProposalsPerParticipant === b.maxProposalsPerParticipant &&
    a.maxParticipants === b.maxParticipants &&
    a.maxVotesPerParticipant === b.maxVotesPerParticipant &&
    a.wheelMode === b.wheelMode &&
    a.richSharePreview === b.richSharePreview &&
    a.allowSeries === b.allowSeries &&
    a.anonymousProposals === b.anonymousProposals &&
    a.letterboxdRatings === b.letterboxdRatings &&
    a.maxAgeRating === b.maxAgeRating &&
    isSameImposedTheme(a.imposedTheme, b.imposedTheme) &&
    a.winnerCount === b.winnerCount
  );
}

export function suggestTemplateName(
  theme: string | null,
  taken: string[],
  numberedName: (index: number) => string
): string {
  const takenLower = new Set(taken.map((name) => name.trim().toLowerCase()));
  const fromTheme = (theme ?? '').trim().slice(0, MAX_EVENT_TEMPLATE_NAME_LENGTH);
  if (fromTheme.length > 0 && !takenLower.has(fromTheme.toLowerCase())) return fromTheme;

  let index = 1;
  while (takenLower.has(numberedName(index).toLowerCase())) index += 1;
  return numberedName(index);
}
