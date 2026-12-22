import { useId, useState } from 'react';
import { Link } from 'react-router';
import PageLayout from '@/shared/components/PageLayout';
import Button, { buttonClass } from '@/shared/components/Button';
import Card from '@/shared/components/Card';
import CountBadge from '@/shared/components/CountBadge';
import { TabPanel, Tabs } from '@/shared/components/Tabs';
import { usePageSeo } from '@/shared/hooks/usePageSeo';
import { absoluteUrl } from '@/shared/seo/siteMeta';
import { useTranslation } from '@/shared/i18n';
import { copyTextToClipboard } from '@/shared/utils/copyTextToClipboard';
import { SUPPORT_EMAIL } from '@/shared/support/supportMailto';
import { assistantServerUrl } from '@/features/auth/api/assistantApi';
import { ROUTES } from '@/app/routes';
import content from './ContentPage.module.css';
import styles from './AssistantsPage.module.css';

const CONNECT_TITLE_ID = 'assistants-connect-title';
const READ_TITLE_ID = 'assistants-read-title';
const ACT_TITLE_ID = 'assistants-act-title';
const EXAMPLES_TITLE_ID = 'assistants-examples-title';

type AssistantTab = 'claude' | 'chatgpt';

const READ_KEYS = ['readEvents', 'readGroups', 'readWatchlist', 'readMovies'] as const;
const ACT_KEYS = ['actPropose', 'actVote', 'actSeen', 'actRate', 'actCreate', 'actDraw'] as const;
const EXAMPLE_KEYS = [
  'exampleVoters',
  'examplePropose',
  'exampleWatchlist',
  'exampleRate',
] as const;

function CopyableCode({
  value,
  copyLabel,
  copiedLabel,
}: Readonly<{ value: string; copyLabel: string; copiedLabel: string }>) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  return (
    <span className={styles.copyable}>
      <code className={styles.code}>{value}</code>
      <Button
        type="button"
        size="sm"
        aria-label={copied ? copiedLabel : copyLabel}
        onClick={() => {
          void copyTextToClipboard(value).then(setCopied);
        }}
      >
        {t(copied ? 'assistantsPage.copied' : 'assistantsPage.copy')}
      </Button>
    </span>
  );
}

function ClaudeExchange() {
  const { t } = useTranslation();
  return (
    <figure className={styles.example} aria-labelledby="assistants-example-caption">
      <Card surface="sunken" radius="lg" padding="md" className={styles.exchange}>
        <p className={styles.question}>{t('assistantsPage.exampleQuestion')}</p>
        <p className={styles.answer}>{t('assistantsPage.exampleAnswer')}</p>
        <p className={styles.question}>{t('assistantsPage.exampleReply')}</p>
        <div className={styles.confirm}>
          <p className={styles.confirmText}>
            {t('assistantsPage.exampleConfirmLabel')}{' '}
            <strong>{t('assistantsPage.exampleConfirmAction')}</strong>
          </p>
          <span className={styles.confirmActions} aria-hidden>
            <span className={buttonClass({ size: 'sm' })}>{t('assistantsPage.exampleDeny')}</span>
            <span className={buttonClass({ variant: 'primary', size: 'sm' })}>
              {t('assistantsPage.exampleAllow')}
            </span>
          </span>
        </div>
      </Card>
      <figcaption id="assistants-example-caption" className={styles.caption}>
        {t('assistantsPage.exampleCaption')}
      </figcaption>
    </figure>
  );
}

function ConnectSteps({
  server,
  settingsStep,
  authorizeStep,
}: Readonly<{ server: string; settingsStep: string; authorizeStep: string }>) {
  const { t } = useTranslation();
  return (
    <ol className={styles.steps} aria-labelledby={CONNECT_TITLE_ID}>
      <li className={styles.step}>
        <CountBadge value={1} aria-hidden />
        <span>{settingsStep}</span>
      </li>
      <li className={styles.step}>
        <CountBadge value={2} aria-hidden />
        <span className={styles.stepBody}>
          {t('assistantsPage.connectStepAddress')}
          <CopyableCode
            value={server}
            copyLabel={t('assistantsPage.copyAddress')}
            copiedLabel={t('assistantsPage.addressCopied')}
          />
        </span>
      </li>
      <li className={styles.step}>
        <CountBadge value={3} aria-hidden />
        <span>{authorizeStep}</span>
      </li>
    </ol>
  );
}

export default function AssistantsPage() {
  const { t } = useTranslation();
  const tabsId = useId();
  const [assistant, setAssistant] = useState<AssistantTab>('claude');
  const server = assistantServerUrl();
  const command = `claude mcp add --transport http movie-picker ${server}`;

  usePageSeo({
    title: t('assistantsPage.title'),
    description: t('assistantsPage.seoDescription'),
    canonical: absoluteUrl(ROUTES.assistants),
  });

  return (
    <PageLayout className={content.layout}>
      <h1 className={content.title}>{t('assistantsPage.title')}</h1>
      <p className={styles.intro}>{t('assistantsPage.intro')}</p>

      <ClaudeExchange />

      <section className={content.section}>
        <h2 id={CONNECT_TITLE_ID} className={content.sectionTitle}>
          {t('assistantsPage.connectTitle')}
        </h2>
        <Tabs
          idBase={tabsId}
          variant="pill"
          ariaLabel={t('assistantsPage.connectTabsLabel')}
          active={assistant}
          onChange={setAssistant}
          tabs={[
            { key: 'claude', label: t('assistantsPage.connectTabClaude') },
            { key: 'chatgpt', label: t('assistantsPage.connectTabChatGpt') },
          ]}
        />
        <TabPanel idBase={tabsId} tabKey="claude" active={assistant === 'claude'}>
          <ConnectSteps
            server={server}
            settingsStep={t('assistantsPage.connectStepSettings')}
            authorizeStep={t('assistantsPage.connectStepAuthorize')}
          />
          <h3 className={styles.label}>{t('assistantsPage.claudeCodeTitle')}</h3>
          <CopyableCode
            value={command}
            copyLabel={t('assistantsPage.copyCommand')}
            copiedLabel={t('assistantsPage.commandCopied')}
          />
          <p className={styles.hint}>{t('assistantsPage.claudeCodeHint')}</p>
        </TabPanel>
        <TabPanel idBase={tabsId} tabKey="chatgpt" active={assistant === 'chatgpt'}>
          <ConnectSteps
            server={server}
            settingsStep={t('assistantsPage.chatGptStepSettings')}
            authorizeStep={t('assistantsPage.chatGptStepAuthorize')}
          />
        </TabPanel>
      </section>

      <section className={content.section}>
        <h2 className={content.sectionTitle}>{t('assistantsPage.capabilitiesTitle')}</h2>
        <h3 id={READ_TITLE_ID} className={styles.label}>
          {t('assistantsPage.readTitle')}
        </h3>
        <ul className={content.sectionList} aria-labelledby={READ_TITLE_ID}>
          {READ_KEYS.map((key) => (
            <li key={key}>{t(`assistantsPage.${key}`)}</li>
          ))}
        </ul>
        <h3 id={ACT_TITLE_ID} className={styles.label}>
          {t('assistantsPage.actTitle')}
        </h3>
        <ul className={content.sectionList} aria-labelledby={ACT_TITLE_ID}>
          {ACT_KEYS.map((key) => (
            <li key={key}>{t(`assistantsPage.${key}`)}</li>
          ))}
        </ul>
        <p className={styles.hint}>{t('assistantsPage.actConfirm')}</p>
      </section>

      <section className={content.section}>
        <h2 id={EXAMPLES_TITLE_ID} className={content.sectionTitle}>
          {t('assistantsPage.examplesTitle')}
        </h2>
        <ul className={styles.examples} aria-labelledby={EXAMPLES_TITLE_ID}>
          {EXAMPLE_KEYS.map((key) => (
            <li key={key}>{t(`assistantsPage.${key}`)}</li>
          ))}
        </ul>
      </section>

      <section className={content.section}>
        <h2 className={content.sectionTitle}>{t('assistantsPage.dataTitle')}</h2>
        <p>
          {t('assistantsPage.dataBody')} {t('assistantsPage.dataPrivacyLead')}{' '}
          <Link to={ROUTES.privacyPolicy}>{t('assistantsPage.dataPrivacyLink')}</Link>.
        </p>
      </section>

      <section className={content.section}>
        <h2 className={content.sectionTitle}>{t('assistantsPage.helpTitle')}</h2>
        <p>
          {t('assistantsPage.helpBody')} <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
        </p>
      </section>
    </PageLayout>
  );
}
