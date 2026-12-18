import type { Translate } from '@/shared/i18n';
import type { CreateEventFieldErrors } from '@/features/events/lib/createEventValidation';
import { describeTemplateConfig } from '@/features/events/lib/describeTemplateConfig';
import {
  buildTemplateDraft,
  defaultTemplateFields,
  isSameTemplateConfig,
  templateToDraft,
  type TemplateConfigDraft,
} from '@/features/events/lib/eventTemplateDraft';
import type { EventTemplateData } from '@/features/events/types';

export type RulesOrigin =
  | { kind: 'defaults' }
  | { kind: 'template' }
  | { kind: 'night'; slug: string; title: string; draft: TemplateConfigDraft | null };

function withoutTheme(draft: TemplateConfigDraft): TemplateConfigDraft {
  return { ...draft, theme: null };
}

function sameRules(left: TemplateConfigDraft, right: TemplateConfigDraft): boolean {
  return isSameTemplateConfig(withoutTheme(left), withoutTheme(right));
}

type RulesSummary =
  | { kind: 'template'; template: EventTemplateData }
  | { kind: 'night'; slug: string; title: string }
  | { kind: 'defaults' }
  | { kind: 'custom' };

export function summarizeRules(
  draft: TemplateConfigDraft,
  origin: RulesOrigin,
  appliedTemplate: EventTemplateData | null
): RulesSummary {
  if (
    origin.kind === 'template' &&
    appliedTemplate !== null &&
    sameRules(draft, templateToDraft(appliedTemplate))
  ) {
    return { kind: 'template', template: appliedTemplate };
  }
  if (origin.kind === 'night' && origin.draft !== null && sameRules(draft, origin.draft)) {
    return { kind: 'night', slug: origin.slug, title: origin.title };
  }
  if (sameRules(draft, buildTemplateDraft(defaultTemplateFields()))) return { kind: 'defaults' };
  return { kind: 'custom' };
}

function capitalized(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function rulesSummaryText(
  summary: RulesSummary,
  draft: TemplateConfigDraft,
  t: Translate
): string {
  switch (summary.kind) {
    case 'template':
      return summary.template.name;
    case 'night':
      return t('events.create.rules.likeItem', { title: summary.title });
    case 'defaults':
      return t('events.create.rules.defaultsSummary');
    default: {
      const described = describeTemplateConfig(withoutTheme(draft), t);
      return described === t('events.settings.summary.defaults')
        ? t('events.form.rulesCustom')
        : capitalized(described);
    }
  }
}

export function hasLimitError(errors: CreateEventFieldErrors): boolean {
  return Boolean(errors.maxParticipants || errors.maxProposals || errors.maxVotes);
}

export function firstInvalidPart(
  errors: CreateEventFieldErrors
): 'title' | 'when' | 'rules' | null {
  if (errors.title) return 'title';
  if (errors.date || errors.time) return 'when';
  if (hasLimitError(errors)) return 'rules';
  return null;
}
