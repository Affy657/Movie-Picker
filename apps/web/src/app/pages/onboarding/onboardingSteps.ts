export const ONBOARDING_STEPS = [
  'name',
  'photo',
  'banner',
  'settings',
  'letterboxd',
  'notifications',
  'install',
] as const;

export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export type OnboardingDevice = {
  pushSupported: boolean;
  needsHomeScreen: boolean;
  canInstall: boolean;
};

function isOffered(step: OnboardingStep, device: OnboardingDevice): boolean {
  if (step === 'notifications') return device.pushSupported || device.needsHomeScreen;
  if (step === 'install') return device.canInstall;
  return true;
}

export function availableOnboardingSteps(device: OnboardingDevice): OnboardingStep[] {
  return ONBOARDING_STEPS.filter((step) => isOffered(step, device));
}

export function firstOnboardingStep(
  steps: ReadonlyArray<OnboardingStep>,
  saved: string | null
): number {
  const index = steps.findIndex((step) => step === saved);
  return Math.max(index, 0);
}
