import type { ApiSchemas } from '@/shared/api/contract';

export type TriggerWarning = ApiSchemas['TriggerWarning'];

export const TRIGGER_WARNINGS: readonly TriggerWarning[] = [
  'sexualViolence',
  'animalDeath',
  'flashingLights',
  'suicide',
  'selfHarm',
  'childAbuse',
  'domesticViolence',
  'vomiting',
];

export function visibleTriggerWarnings(
  warnings: readonly TriggerWarning[] | null | undefined,
  hidden: readonly TriggerWarning[] | null | undefined
): TriggerWarning[] {
  const present = new Set(warnings ?? []);
  const masked = new Set(hidden ?? []);
  return TRIGGER_WARNINGS.filter((warning) => present.has(warning) && !masked.has(warning));
}
