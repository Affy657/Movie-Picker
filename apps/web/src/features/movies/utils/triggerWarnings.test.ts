import { describe, expect, it } from 'vitest';
import { TRIGGER_WARNINGS, visibleTriggerWarnings } from './triggerWarnings';

describe('visibleTriggerWarnings', () => {
  it('keeps the warnings in the order of the list', () => {
    expect(visibleTriggerWarnings(['vomiting', 'sexualViolence', 'animalDeath'], [])).toEqual([
      'sexualViolence',
      'animalDeath',
      'vomiting',
    ]);
  });

  it('leaves out the types the member hid', () => {
    expect(visibleTriggerWarnings(['suicide', 'animalDeath'], ['suicide'])).toEqual([
      'animalDeath',
    ]);
  });

  it('gives nothing for no warning', () => {
    expect(visibleTriggerWarnings(undefined, undefined)).toEqual([]);
  });

  it('lists the eight types', () => {
    expect(TRIGGER_WARNINGS).toEqual([
      'sexualViolence',
      'animalDeath',
      'flashingLights',
      'suicide',
      'selfHarm',
      'childAbuse',
      'domesticViolence',
      'vomiting',
    ]);
  });
});
