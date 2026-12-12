import { describe, expect, it } from 'vitest';
import { availableOnboardingSteps, firstOnboardingStep } from './onboardingSteps';

const everywhere = { pushSupported: true, needsHomeScreen: false, canInstall: true };

describe('availableOnboardingSteps', () => {
  it('lists the seven steps in order when the device can do everything', () => {
    expect(availableOnboardingSteps(everywhere)).toEqual([
      'name',
      'photo',
      'banner',
      'settings',
      'letterboxd',
      'notifications',
      'install',
    ]);
  });

  it('drops the notifications when the browser cannot receive them, even from the home screen', () => {
    expect(
      availableOnboardingSteps({ ...everywhere, pushSupported: false, needsHomeScreen: false })
    ).not.toContain('notifications');
  });

  it('keeps the notifications on an iPhone that has to add the app to its home screen first', () => {
    expect(
      availableOnboardingSteps({ ...everywhere, pushSupported: false, needsHomeScreen: true })
    ).toContain('notifications');
  });

  it('drops the installation when the app cannot be installed', () => {
    expect(availableOnboardingSteps({ ...everywhere, canInstall: false })).toEqual([
      'name',
      'photo',
      'banner',
      'settings',
      'letterboxd',
      'notifications',
    ]);
  });
});

describe('firstOnboardingStep', () => {
  const steps = availableOnboardingSteps({ ...everywhere, canInstall: false });

  it('starts at the step that was saved', () => {
    expect(firstOnboardingStep(steps, 'settings')).toBe(3);
  });

  it('starts at the first step when nothing was saved', () => {
    expect(firstOnboardingStep(steps, null)).toBe(0);
  });

  it('starts at the first step when the saved step is not offered on this device', () => {
    expect(firstOnboardingStep(steps, 'install')).toBe(0);
  });
});
