import { describe, it, expect } from 'vitest';
import {
  buildTemplateDraft,
  configToFields,
  defaultTemplateFields,
  draftToConfigPatch,
  isDefaultTemplateDraft,
  isSameTemplateConfig,
  suggestTemplateName,
  templateToDraft,
  type TemplateConfigDraft,
} from './eventTemplateDraft';
import {
  DEFAULT_PARTICIPANT_LIMIT,
  DEFAULT_PROPOSAL_LIMIT,
  DEFAULT_VOTE_LIMIT,
  type EventTemplateData,
} from '@/features/events/types';

const baseFields = {
  themeEmoji: '',
  themeText: '',
  proposalLimitEnabled: true,
  maxProposals: '3',
  participantLimitEnabled: true,
  maxParticipants: '8',
  voteLimitEnabled: false,
  maxVotes: '',
  wheelMode: 'weightedByVotes' as const,
  richSharePreview: true,
  allowSeries: false,
  anonymousProposals: false,
  letterboxdRatings: false,
  maxAgeRating: null,
  imposedTheme: null,
  winnerCount: '1',
};

const baseDraft: TemplateConfigDraft = {
  theme: null,
  maxProposalsPerParticipant: 3,
  maxParticipants: 8,
  maxVotesPerParticipant: null,
  wheelMode: 'weightedByVotes',
  richSharePreview: true,
  allowSeries: false,
  anonymousProposals: false,
  letterboxdRatings: false,
  maxAgeRating: null,
  imposedTheme: null,
  winnerCount: 1,
};

const horrorOfThe80s = { genreIds: [27], yearFrom: 1980, yearTo: 1989, person: null };

describe('buildTemplateDraft', () => {
  it('joins emoji and text into a single theme', () => {
    const draft = buildTemplateDraft({ ...baseFields, themeEmoji: '🎃', themeText: 'Halloween' });

    expect(draft.theme).toBe('🎃 Halloween');
  });

  it('keeps the emoji alone when there is no text', () => {
    expect(buildTemplateDraft({ ...baseFields, themeEmoji: '🎃' }).theme).toBe('🎃');
  });

  it('trims the text and drops an empty theme', () => {
    expect(buildTemplateDraft({ ...baseFields, themeText: '   ' }).theme).toBeNull();
  });

  it('reads a disabled limit as no limit, whatever the counter says', () => {
    const draft = buildTemplateDraft({
      ...baseFields,
      proposalLimitEnabled: false,
      participantLimitEnabled: false,
    });

    expect(draft.maxProposalsPerParticipant).toBeNull();
    expect(draft.maxParticipants).toBeNull();
  });

  it('falls back to the default limit when the counter is enabled but unusable', () => {
    const draft = buildTemplateDraft({ ...baseFields, maxProposals: '', maxParticipants: '0' });

    expect(draft.maxProposalsPerParticipant).toBe(DEFAULT_PROPOSAL_LIMIT);
    expect(draft.maxParticipants).toBe(DEFAULT_PARTICIPANT_LIMIT);
  });

  it('reads a limit at the cap as a limit, only the switch means no limit', () => {
    const draft = buildTemplateDraft({ ...baseFields, maxProposals: '15', maxParticipants: '50' });

    expect(draft.maxProposalsPerParticipant).toBe(15);
    expect(draft.maxParticipants).toBe(50);
  });

  it('keeps a limit above the cap as typed, the validation against the served caps refuses it', () => {
    const draft = buildTemplateDraft({ ...baseFields, maxProposals: '16', maxParticipants: '51' });

    expect(draft.maxProposalsPerParticipant).toBe(16);
    expect(draft.maxParticipants).toBe(51);
  });

  it('reads the vote budget only when the limit is enabled, falling back to the default', () => {
    const enabled = { ...baseFields, voteLimitEnabled: true };
    expect(buildTemplateDraft({ ...enabled, maxVotes: '4' }).maxVotesPerParticipant).toBe(4);
    expect(buildTemplateDraft({ ...enabled, maxVotes: '' }).maxVotesPerParticipant).toBe(
      DEFAULT_VOTE_LIMIT
    );
    expect(buildTemplateDraft({ ...enabled, maxVotes: '0' }).maxVotesPerParticipant).toBe(
      DEFAULT_VOTE_LIMIT
    );
    expect(buildTemplateDraft({ ...baseFields, maxVotes: '4' }).maxVotesPerParticipant).toBeNull();
  });

  it('turns a config back into form fields, the default counter waiting behind a disabled limit', () => {
    const fields = configToFields({
      theme: '🎃 Halloween',
      maxProposalsPerParticipant: null,
      maxParticipants: 8,
      maxVotesPerParticipant: 2,
      wheelMode: 'strictRandom',
      richSharePreview: false,
      allowSeries: true,
      anonymousProposals: false,
      letterboxdRatings: false,
      winnerCount: 3,
    });

    expect(fields).toEqual({
      themeEmoji: '🎃',
      themeText: 'Halloween',
      proposalLimitEnabled: false,
      maxProposals: String(DEFAULT_PROPOSAL_LIMIT),
      participantLimitEnabled: true,
      maxParticipants: '8',
      voteLimitEnabled: true,
      maxVotes: '2',
      wheelMode: 'strictRandom',
      richSharePreview: false,
      allowSeries: true,
      anonymousProposals: false,
      letterboxdRatings: false,
      maxAgeRating: null,
      imposedTheme: null,
      winnerCount: '3',
    });
    expect(buildTemplateDraft(fields).maxProposalsPerParticipant).toBeNull();
    expect(buildTemplateDraft(fields).maxParticipants).toBe(8);
  });

  it('gives back the emoji of a theme that has no text or a multi-part emoji', () => {
    const config = { ...baseDraft, winnerCount: 1 };

    expect(configToFields({ ...config, theme: '🎃' })).toMatchObject({
      themeEmoji: '🎃',
      themeText: '',
    });
    expect(configToFields({ ...config, theme: '👨‍👩‍👧 Famille' })).toMatchObject({
      themeEmoji: '👨‍👩‍👧',
      themeText: 'Famille',
    });
    expect(buildTemplateDraft(configToFields({ ...config, theme: '🎃' })).theme).toBe('🎃');
  });

  it('reads a limit stored at the cap as enabled', () => {
    const fields = configToFields({
      theme: null,
      maxProposalsPerParticipant: 15,
      maxParticipants: 50,
      maxVotesPerParticipant: null,
      wheelMode: 'weightedByVotes',
      richSharePreview: true,
      allowSeries: false,
      anonymousProposals: false,
      letterboxdRatings: false,
      winnerCount: 1,
    });

    expect(fields.proposalLimitEnabled).toBe(true);
    expect(fields.participantLimitEnabled).toBe(true);
  });

  it('projects a draft onto the config patch, null limits sent as zero', () => {
    expect(draftToConfigPatch({ ...baseDraft, theme: null, maxParticipants: null })).toEqual({
      theme: '',
      maxProposalsPerParticipant: 3,
      maxParticipants: 0,
      maxVotesPerParticipant: 0,
      wheelMode: 'weightedByVotes',
      richSharePreview: true,
      allowSeries: false,
      anonymousProposals: false,
      letterboxdRatings: false,
      clearMaxAgeRating: true,
      imposedTheme: { genreIds: [] },
      winnerCount: 1,
    });
  });

  it('rejects a non-numeric or fractional limit as the default limit', () => {
    expect(
      buildTemplateDraft({ ...baseFields, maxProposals: 'abc' }).maxProposalsPerParticipant
    ).toBe(DEFAULT_PROPOSAL_LIMIT);
    expect(
      buildTemplateDraft({ ...baseFields, maxProposals: '2.5' }).maxProposalsPerParticipant
    ).toBe(DEFAULT_PROPOSAL_LIMIT);
    expect(
      buildTemplateDraft({ ...baseFields, voteLimitEnabled: true, maxVotes: '1.5' })
        .maxVotesPerParticipant
    ).toBe(DEFAULT_VOTE_LIMIT);
  });

  it('carries the wheel mode and the series flag', () => {
    const draft = buildTemplateDraft({
      ...baseFields,
      wheelMode: 'strictRandom',
      richSharePreview: true,
      allowSeries: true,
      anonymousProposals: false,
      letterboxdRatings: false,
    });

    expect(draft.wheelMode).toBe('strictRandom');
    expect(draft.allowSeries).toBe(true);
  });
});

describe('maxAgeRating', () => {
  it('goes from the form fields to the draft and onto the config patch', () => {
    const draft = buildTemplateDraft({ ...baseFields, maxAgeRating: 10 });

    expect(draft.maxAgeRating).toBe(10);
    expect(draftToConfigPatch(draft)).toMatchObject({ maxAgeRating: 10 });
    expect(draftToConfigPatch(draft).clearMaxAgeRating).toBeUndefined();
  });

  it('lifts the limit of the night when the template has none', () => {
    const patch = draftToConfigPatch(buildTemplateDraft(baseFields));

    expect(patch.clearMaxAgeRating).toBe(true);
    expect(patch.maxAgeRating).toBeUndefined();
  });

  it('reads a config without the rule as having no limit', () => {
    expect(configToFields({ ...baseDraft, maxAgeRating: undefined }).maxAgeRating).toBeNull();
    expect(configToFields({ ...baseDraft, maxAgeRating: 0 }).maxAgeRating).toBe(0);
  });
});

describe('imposedTheme', () => {
  it('goes from the form fields to the draft and onto the config patch', () => {
    const draft = buildTemplateDraft({ ...baseFields, imposedTheme: horrorOfThe80s });

    expect(draft.imposedTheme).toEqual(horrorOfThe80s);
    expect(draftToConfigPatch(draft).imposedTheme).toEqual({
      genreIds: [27],
      yearFrom: 1980,
      yearTo: 1989,
    });
  });

  it('reads a config without a theme as imposing nothing', () => {
    expect(configToFields({ ...baseDraft, imposedTheme: undefined }).imposedTheme).toBeNull();
    expect(
      configToFields({
        ...baseDraft,
        imposedTheme: { genreIds: [], yearFrom: null, yearTo: null, person: null },
      }).imposedTheme
    ).toBeNull();
  });

  it('compares two themes by what they impose', () => {
    expect(
      isSameTemplateConfig(
        { ...baseDraft, imposedTheme: horrorOfThe80s },
        { ...baseDraft, imposedTheme: { ...horrorOfThe80s, genreIds: [27] } }
      )
    ).toBe(true);
  });
});

describe('templateToDraft', () => {
  it('drops the identity and keeps the configuration', () => {
    const template: EventTemplateData = {
      id: 't1',
      name: 'Soirée horreur',
      theme: '🎃 Halloween',
      maxProposalsPerParticipant: 3,
      maxParticipants: 8,
      maxVotesPerParticipant: 2,
      wheelMode: 'strictRandom',
      richSharePreview: true,
      allowSeries: true,
      anonymousProposals: false,
      letterboxdRatings: false,
      hideAdultTitles: true,
      maxAgeRating: 12,
      imposedTheme: horrorOfThe80s,
      winnerCount: 2,
    };

    expect(templateToDraft(template)).toEqual({
      theme: '🎃 Halloween',
      maxProposalsPerParticipant: 3,
      maxParticipants: 8,
      maxVotesPerParticipant: 2,
      wheelMode: 'strictRandom',
      richSharePreview: true,
      allowSeries: true,
      anonymousProposals: false,
      letterboxdRatings: false,
      maxAgeRating: 12,
      imposedTheme: horrorOfThe80s,
      winnerCount: 2,
    });
  });
});

describe('buildTemplateDraft winner count', () => {
  it('keeps the chosen winner count', () => {
    expect(buildTemplateDraft({ ...baseFields, winnerCount: '4' }).winnerCount).toBe(4);
  });

  it('falls back to a single winner when the field is unusable', () => {
    expect(buildTemplateDraft({ ...baseFields, winnerCount: '' }).winnerCount).toBe(1);
    expect(buildTemplateDraft({ ...baseFields, winnerCount: '99' }).winnerCount).toBe(1);
  });
});

describe('isSameTemplateConfig', () => {
  it('is true for identical drafts', () => {
    expect(isSameTemplateConfig(baseDraft, { ...baseDraft })).toBe(true);
  });

  it.each([
    ['theme', { theme: '🎃 Halloween' }],
    ['maxProposalsPerParticipant', { maxProposalsPerParticipant: 5 }],
    ['maxParticipants', { maxParticipants: null }],
    ['maxVotesPerParticipant', { maxVotesPerParticipant: 3 }],
    ['wheelMode', { wheelMode: 'strictRandom' as const }],
    ['richSharePreview', { richSharePreview: false }],
    ['allowSeries', { allowSeries: true }],
    ['maxAgeRating', { maxAgeRating: 16 }],
    ['imposedTheme', { imposedTheme: horrorOfThe80s }],
  ])('is false when %s differs', (_field, patch) => {
    expect(isSameTemplateConfig(baseDraft, { ...baseDraft, ...patch })).toBe(false);
  });

  it('tells an absent limit from a limit at the cap', () => {
    const noLimit: TemplateConfigDraft = {
      ...baseDraft,
      maxProposalsPerParticipant: null,
      maxParticipants: null,
    };
    const atCap: TemplateConfigDraft = {
      ...baseDraft,
      maxProposalsPerParticipant: 15,
      maxParticipants: 50,
    };

    expect(isSameTemplateConfig(noLimit, atCap)).toBe(false);
  });
});

describe('defaultTemplateFields', () => {
  it('starts with every limit disabled and the default counters ready', () => {
    const fields = defaultTemplateFields();

    expect(fields.proposalLimitEnabled).toBe(false);
    expect(fields.participantLimitEnabled).toBe(false);
    expect(fields.voteLimitEnabled).toBe(false);
    expect(fields.maxProposals).toBe(String(DEFAULT_PROPOSAL_LIMIT));
    expect(fields.maxParticipants).toBe(String(DEFAULT_PARTICIPANT_LIMIT));
    expect(fields.maxVotes).toBe(String(DEFAULT_VOTE_LIMIT));
    expect(isDefaultTemplateDraft(buildTemplateDraft(fields))).toBe(true);
  });
});

describe('isDefaultTemplateDraft', () => {
  it('is false as soon as one setting leaves the defaults', () => {
    const defaults = buildTemplateDraft(defaultTemplateFields());

    expect(isDefaultTemplateDraft({ ...defaults, theme: '🎃 Halloween' })).toBe(false);
    expect(isDefaultTemplateDraft({ ...defaults, maxParticipants: 8 })).toBe(false);
    expect(isDefaultTemplateDraft({ ...defaults, winnerCount: 2 })).toBe(false);
  });

  it('counts a limit written at the cap as a choice of the host', () => {
    const defaults = buildTemplateDraft(defaultTemplateFields());

    expect(isDefaultTemplateDraft({ ...defaults, maxParticipants: 50 })).toBe(false);
  });
});

describe('suggestTemplateName', () => {
  const numbered = (index: number) => `Template ${index}`;

  it('proposes the theme when there is one', () => {
    expect(suggestTemplateName('🎃 Halloween', [], numbered)).toBe('🎃 Halloween');
  });

  it('falls back to a numbered name without a theme', () => {
    expect(suggestTemplateName(null, [], numbered)).toBe('Template 1');
  });

  it('skips numbers already taken', () => {
    expect(suggestTemplateName(null, ['Template 1', 'Template 2'], numbered)).toBe('Template 3');
  });

  it('falls back to a numbered name when the theme is already taken', () => {
    expect(suggestTemplateName('🎃 Halloween', ['🎃 Halloween'], numbered)).toBe('Template 1');
  });

  it('ignores case when checking what is taken', () => {
    expect(suggestTemplateName('Halloween', ['HALLOWEEN'], numbered)).toBe('Template 1');
  });

  it('truncates a theme longer than the allowed name', () => {
    const name = suggestTemplateName('a'.repeat(80), [], numbered);

    expect(name).toHaveLength(60);
  });
});
