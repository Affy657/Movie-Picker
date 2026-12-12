import { describe, expect, it } from 'vitest';
import { availableOnboardingSteps, resumeOnboardingStep } from './onboardingSteps';

const everywhere = { pushSupported: true, canInstall: true };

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

  it('drops the notifications when the browser cannot receive them', () => {
    expect(availableOnboardingSteps({ ...everywhere, pushSupported: false })).not.toContain(
      'notifications'
    );
  });

  it('drops the installation when the app cannot be installed', () => {
    expect(availableOnboardingSteps({ ...everywhere, canInstall: false })).not.toContain('install');
  });
});

describe('resumeOnboardingStep', () => {
  const steps = availableOnboardingSteps({ pushSupported: false, canInstall: true });

  it('resumes at the step that was saved', () => {
    expect(resumeOnboardingStep(steps, 'settings')).toBe('settings');
  });

  it('starts with the name when nothing was saved', () => {
    expect(resumeOnboardingStep(steps, null)).toBe('name');
  });

  it('goes on with the next step when the saved one is not offered on this device', () => {
    expect(resumeOnboardingStep(steps, 'notifications')).toBe('install');
  });

  it('has nothing left when the saved step was the last one and is no longer offered', () => {
    expect(resumeOnboardingStep(['name', 'photo'], 'install')).toBeNull();
  });
});
