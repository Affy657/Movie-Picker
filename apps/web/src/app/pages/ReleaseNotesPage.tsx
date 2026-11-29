import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import changelogSource from '../../../../../CHANGELOG.md?raw';
import PageLayout from '@/shared/components/PageLayout';
import { usePageSeo } from '@/shared/hooks/usePageSeo';
import { pageTitle } from '@/shared/hooks/useDocumentTitle';
import { absoluteUrl } from '@/shared/seo/siteMeta';
import { useTranslation } from '@/shared/i18n';
import { ROUTES } from '@/app/routes';
import { lastSeenReleaseNotes, markReleaseNotesSeen } from '@/shared/releaseNotesSeen';
import { parseChangelog } from './releaseNotes/parseChangelog';
import ReleaseTimeline from './releaseNotes/ReleaseTimeline';
import content from './ContentPage.module.css';
import styles from './ReleaseNotesPage.module.css';

const RELEASES = parseChangelog(changelogSource);

export default function ReleaseNotesPage() {
  const { t, locale } = useTranslation();
  const { hash } = useLocation();
  const [seenVersion] = useState(lastSeenReleaseNotes);
  usePageSeo({
    title: pageTitle(t('releaseNotes.title')),
    description: t('releaseNotes.intro'),
    canonical: absoluteUrl(ROUTES.releaseNotes),
  });
  useEffect(() => markReleaseNotesSeen(), []);

  return (
    <PageLayout className={styles.layout}>
      <ReleaseTimeline
        releases={RELEASES}
        seenVersion={seenVersion}
        targeted={hash.slice(1)}
        header={
          <>
            <h1 className={content.title}>{t('releaseNotes.title')}</h1>
            <p className={styles.intro}>{t('releaseNotes.intro')}</p>
            {locale === 'fr' ? null : <p className={styles.note}>{t('releaseNotes.frenchOnly')}</p>}
          </>
        }
      />
    </PageLayout>
  );
}
