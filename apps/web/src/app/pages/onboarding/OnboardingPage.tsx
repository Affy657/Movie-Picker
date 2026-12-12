import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Link, Navigate, useSearchParams } from 'react-router';
import PageFallback from '@/app/components/PageFallback';
import { ROUTES } from '@/app/routes';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import type { UserProfile } from '@/features/auth/types';
import { endOnboarding, readOnboarding, saveOnboardingStep } from '@/features/auth/welcome';
import { isPushSupported } from '@/features/notifications/hooks/usePushNotifications';
import Button, { buttonClass } from '@/shared/components/Button';
import PageLayout from '@/shared/components/PageLayout';
import { pageTitle } from '@/shared/hooks/useDocumentTitle';
import { useNoindexPage } from '@/shared/hooks/usePageSeo';
import { isIosRuntime, isStandaloneRuntime, usePwaInstall } from '@/shared/hooks/usePwaInstall';
import { useTranslation, type TranslationKey } from '@/shared/i18n';
import { safeReturnTo } from '@/shared/utils/returnTo';
import BannerStep from './BannerStep';
import InstallStep from './InstallStep';
import LetterboxdStep from './LetterboxdStep';
import NameStep from './NameStep';
import NotificationsStep from './NotificationsStep';
import OnboardingDone from './OnboardingDone';
import PhotoStep from './PhotoStep';
import SettingsStep from './SettingsStep';
import {
  availableOnboardingSteps,
  firstOnboardingStep,
  type OnboardingStep,
} from './onboardingSteps';
import styles from './OnboardingPage.module.css';

const NAME_FORM_ID = 'onboarding-name-form';

const STEP_TITLE_KEYS: Readonly<Record<OnboardingStep, TranslationKey>> = {
  name: 'onboarding.name.title',
  photo: 'onboarding.photo.title',
  banner: 'onboarding.banner.title',
  settings: 'onboarding.settings.title',
  letterboxd: 'onboarding.letterboxd.title',
  notifications: 'onboarding.notifications.title',
  install: 'onboarding.install.title',
};

type StepContentProps = {
  step: OnboardingStep;
  user: UserProfile;
  needsHomeScreen: boolean;
  onSavingChange: (saving: boolean) => void;
  onDone: () => void;
};

function StepContent({
  step,
  user,
  needsHomeScreen,
  onSavingChange,
  onDone,
}: Readonly<StepContentProps>) {
  switch (step) {
    case 'name':
      return (
        <NameStep
          user={user}
          formId={NAME_FORM_ID}
          onSavingChange={onSavingChange}
          onDone={onDone}
        />
      );
    case 'photo':
      return <PhotoStep user={user} />;
    case 'banner':
      return <BannerStep user={user} />;
    case 'settings':
      return <SettingsStep />;
    case 'letterboxd':
      return <LetterboxdStep user={user} />;
    case 'notifications':
      return <NotificationsStep needsHomeScreen={needsHomeScreen} />;
    case 'install':
      return <InstallStep />;
  }
}

export default function OnboardingPage() {
  const { t } = useTranslation();
  const { user, isLoading } = useAuth();
  const [searchParams] = useSearchParams();
  const returnTo = safeReturnTo(searchParams.get('returnTo'));
  useNoindexPage(pageTitle(t('onboarding.documentTitle')), ROUTES.welcome);

  const { shouldShow: canInstall } = usePwaInstall();
  const [progress] = useState(readOnboarding);
  const [device] = useState(() => {
    const needsHomeScreen = isIosRuntime() && !isStandaloneRuntime();
    const steps = availableOnboardingSteps({
      pushSupported: isPushSupported(),
      needsHomeScreen,
      canInstall,
    });
    return { needsHomeScreen, steps };
  });
  const { steps } = device;
  const [index, setIndex] = useState(() => firstOnboardingStep(steps, progress?.step ?? null));
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  useEffect(() => {
    if (moved.current) titleRef.current?.focus();
  }, [index, done]);

  if (!user) return isLoading ? <PageFallback /> : <Navigate to={ROUTES.home} replace />;
  if (!progress && !done) return <Navigate to={returnTo} replace />;

  function goTo(next: number) {
    moved.current = true;
    const nextStep = steps[next];
    if (nextStep === undefined) {
      endOnboarding();
      setDone(true);
      return;
    }
    saveOnboardingStep(nextStep);
    setIndex(next);
  }

  if (done) {
    return (
      <PageLayout className={styles.page}>
        <OnboardingDone user={user} returnTo={returnTo} titleRef={titleRef} />
      </PageLayout>
    );
  }

  const step = steps[index] ?? 'name';
  const isLast = index === steps.length - 1;
  const submitsForm = step === 'name';
  const goNext = () => goTo(index + 1);

  return (
    <PageLayout className={styles.page}>
      <div className={styles.flow}>
        <div className={styles.top}>
          <div className={styles.progress}>
            <div className={styles.segments} aria-hidden="true">
              {steps.map((key, position) => (
                <span
                  key={key}
                  className={clsx(
                    styles.segment,
                    position < index && styles.segmentDone,
                    position === index && styles.segmentCurrent
                  )}
                />
              ))}
            </div>
            <p className={styles.stepCount}>
              {t('onboarding.progress', {
                current: String(index + 1),
                total: String(steps.length),
              })}
            </p>
          </div>
          <Link
            to={returnTo}
            className={buttonClass({ variant: 'ghost', size: 'sm', className: styles.later })}
          >
            {t('onboarding.later')}
          </Link>
        </div>

        <h1 ref={titleRef} tabIndex={-1} className={styles.title}>
          {t(STEP_TITLE_KEYS[step])}
        </h1>

        <div className={styles.body}>
          <StepContent
            key={step}
            step={step}
            user={user}
            needsHomeScreen={device.needsHomeScreen}
            onSavingChange={setSaving}
            onDone={goNext}
          />
        </div>

        <div className={styles.footer}>
          <Button variant="ghost" disabled={saving} onClick={goNext}>
            {t('onboarding.skip')}
          </Button>
          <Button
            variant="primary"
            loading={saving}
            type={submitsForm ? 'submit' : 'button'}
            form={submitsForm ? NAME_FORM_ID : undefined}
            onClick={submitsForm ? undefined : goNext}
          >
            {isLast ? t('onboarding.finish') : t('onboarding.next')}
          </Button>
        </div>
      </div>
    </PageLayout>
  );
}
