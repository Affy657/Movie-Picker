import { useEffect, useRef, useState, type MouseEvent } from 'react';
import clsx from 'clsx';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import PageFallback from '@/app/components/PageFallback';
import { ROUTES } from '@/app/routes';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import type { UserProfile } from '@/features/auth/types';
import {
  closeProfilePromptFor,
  endOnboarding,
  readOnboarding,
  saveOnboardingStep,
} from '@/features/auth/welcome';
import { isPushSupported } from '@/features/notifications/hooks/usePushNotifications';
import Button, { buttonClass, withNudgedText } from '@/shared/components/Button';
import PageLayout from '@/shared/components/PageLayout';
import { pageTitle } from '@/shared/hooks/useDocumentTitle';
import { useNoindexPage } from '@/shared/hooks/usePageSeo';
import { usePwaInstall, type PwaInstallMode } from '@/shared/hooks/usePwaInstall';
import { useTranslation, type TranslationKey } from '@/shared/i18n';
import { safeReturnTo } from '@/shared/utils/returnTo';
import { returnsToEvent } from '@/features/auth/utils/eventReturn';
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
  resumeOnboardingStep,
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
  onSavingChange: (saving: boolean) => void;
  onDone: () => void;
};

function StepContent({ step, user, onSavingChange, onDone }: Readonly<StepContentProps>) {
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
      return <PhotoStep user={user} onBusyChange={onSavingChange} />;
    case 'banner':
      return <BannerStep user={user} onBusyChange={onSavingChange} />;
    case 'settings':
      return <SettingsStep />;
    case 'letterboxd':
      return <LetterboxdStep user={user} />;
    case 'notifications':
      return <NotificationsStep />;
    case 'install':
      return <InstallStep />;
  }
}

function offersInstall(mode: PwaInstallMode | null): boolean {
  return mode === 'native' || mode === 'ios';
}

export default function OnboardingPage() {
  const { t } = useTranslation();
  const { user, isLoading } = useAuth();
  const [searchParams] = useSearchParams();
  const returnTo = safeReturnTo(searchParams.get('returnTo'));
  useNoindexPage(pageTitle(t('onboarding.documentTitle')), ROUTES.welcome);

  const { mode } = usePwaInstall();
  const [progress] = useState(readOnboarding);
  const [pushSupported] = useState(isPushSupported);
  const allSteps = availableOnboardingSteps({ pushSupported, canInstall: offersInstall(mode) });
  const [wanted, setWanted] = useState(() => progress?.step ?? null);
  const navigate = useNavigate();
  const namesBeforeTheNight = returnsToEvent(returnTo) && (wanted ?? 'name') === 'name';
  const steps = namesBeforeTheNight ? allSteps.slice(0, 1) : allSteps;
  const [finished, setFinished] = useState(false);
  const [saving, setSaving] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const step = resumeOnboardingStep(steps, wanted);
  const done = finished || step === null;

  useEffect(() => {
    if (moved.current) titleRef.current?.focus();
  }, [step, done]);

  useEffect(() => {
    if (step === null) endOnboarding();
  }, [step]);

  if (!user) return isLoading ? <PageFallback /> : <Navigate to={ROUTES.home} replace />;
  if (!progress && !finished) return <Navigate to={returnTo} replace />;

  const index = step === null ? steps.length : steps.indexOf(step);

  function goNext(event: MouseEvent<HTMLButtonElement> | null = null) {
    if (event && event.detail > 1) return;
    moved.current = true;
    if (namesBeforeTheNight) {
      saveOnboardingStep(allSteps[1] ?? 'photo');
      void navigate(returnTo, { replace: true });
      return;
    }
    const nextStep = steps[index + 1];
    if (nextStep === undefined) {
      endOnboarding();
      if (user) closeProfilePromptFor(user.userId);
      setFinished(true);
      return;
    }
    saveOnboardingStep(nextStep);
    setWanted(nextStep);
  }

  if (finished || step === null) {
    return (
      <PageLayout className={styles.page}>
        <OnboardingDone user={user} returnTo={returnTo} titleRef={titleRef} />
      </PageLayout>
    );
  }

  const isLast = index === steps.length - 1 && !namesBeforeTheNight;
  const submitsForm = step === 'name';

  return (
    <PageLayout className={styles.page}>
      <div className={styles.flow}>
        {namesBeforeTheNight ? null : (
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
              {withNudgedText(t('onboarding.later'))}
            </Link>
          </div>
        )}

        <h1 ref={titleRef} tabIndex={-1} className={styles.title}>
          {t(STEP_TITLE_KEYS[step])}
        </h1>

        <div className={styles.body}>
          <StepContent
            key={step}
            step={step}
            user={user}
            onSavingChange={setSaving}
            onDone={() => goNext()}
          />
        </div>

        <div className={styles.footer}>
          <Button variant="ghost" disabled={saving} onClick={goNext}>
            {t('onboarding.skip')}
          </Button>
          <Button
            variant="primary"
            disabled={saving}
            loading={saving && submitsForm}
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
