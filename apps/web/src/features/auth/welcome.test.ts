import { beforeEach, describe, expect, it } from 'vitest';
import {
  afterSignUpDestination,
  endOnboarding,
  readOnboarding,
  saveOnboardingStep,
  startOnboarding,
} from '@/features/auth/welcome';

describe('onboarding progress', () => {
  beforeEach(() => endOnboarding());

  it('has nothing pending for an account that never signed up here', () => {
    expect(readOnboarding()).toBeNull();
  });

  it('starts at the first step after a sign-up', () => {
    startOnboarding();

    expect(readOnboarding()).toEqual({ step: null });
  });

  it('remembers the step reached, so a reload resumes there', () => {
    startOnboarding();
    saveOnboardingStep('banner');

    expect(readOnboarding()).toEqual({ step: 'banner' });
  });

  it('does not resurrect a finished onboarding when a late step is saved', () => {
    startOnboarding();
    endOnboarding();
    saveOnboardingStep('photo');

    expect(readOnboarding()).toBeNull();
  });

  it('ignores a stored value it cannot read', () => {
    localStorage.setItem('mp.onboarding', '{not json');

    expect(readOnboarding()).toBeNull();
  });
});

describe('afterSignUpDestination', () => {
  it('sends a new account to the onboarding, keeping where it was heading', () => {
    expect(afterSignUpDestination('/lists')).toBe('/bienvenue?returnTo=%2Flists');
  });

  it('sends a new account to the onboarding alone when it was heading home', () => {
    expect(afterSignUpDestination('/')).toBe('/bienvenue');
  });

  it('asks a new account invited to a night for its name before the night', () => {
    expect(afterSignUpDestination('/e/soiree-horreur')).toBe(
      '/bienvenue?returnTo=%2Fe%2Fsoiree-horreur'
    );
  });

  it('sends an account named by Google or GitHub straight to the night', () => {
    expect(afterSignUpDestination('/e/soiree-horreur', true)).toBe('/e/soiree-horreur');
  });
});
