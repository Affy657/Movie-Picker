import LegalContentPage from '@/app/pages/LegalContentPage';
import { absoluteUrl } from '@/shared/seo/siteMeta';
import { useTranslation } from '@/shared/i18n';
import { ROUTES } from '@/app/routes';
import { SUPPORT_EMAIL } from '@/shared/support/supportMailto';
import { LEGAL_LAST_UPDATED } from '@/app/pages/legalMeta';

const PHOTO_RULES_ANCHOR = 'regles';

const STREAMING_AVAILABILITY_URL = 'https://www.movieofthenight.com/about/api';

export default function LegalNoticePage() {
  const { t } = useTranslation();
  return (
    <LegalContentPage
      heading={t('legal.noticeTitle')}
      intro={t('legal.noticeIntro')}
      updatedAt={LEGAL_LAST_UPDATED}
      canonical={absoluteUrl(ROUTES.legalNotice)}
      sections={[
        {
          title: t('legal.noticeEditorTitle'),
          body: t('legal.noticeEditorBody', { email: SUPPORT_EMAIL }),
        },
        { title: t('legal.noticePublicationTitle'), body: t('legal.noticePublicationBody') },
        {
          title: t('legal.noticeHostingTitle'),
          body: t('legal.noticeHostingBody'),
          items: [t('legal.noticeHostingWeb'), t('legal.noticeHostingDatabase')],
        },
        {
          title: t('legal.noticeIpTitle'),
          body: t('legal.noticeIpBody'),
          source: { label: t('legal.noticeStreamingSource'), href: STREAMING_AVAILABILITY_URL },
        },
        { title: t('legal.noticeDonationsTitle'), body: t('legal.noticeDonationsBody') },
        {
          title: t('legal.noticeContactTitle'),
          body: t('legal.noticeContactBody', { email: SUPPORT_EMAIL }),
        },
        {
          id: PHOTO_RULES_ANCHOR,
          title: t('legal.rulesTitle'),
          body: t('legal.rulesBody'),
          items: [
            t('legal.rulesViolent'),
            t('legal.rulesPerson'),
            t('legal.rulesImpersonation'),
            t('legal.rulesIllegal'),
          ],
          numbered: true,
          closing: [t('legal.rulesSuspension'), t('legal.rulesDecision', { email: SUPPORT_EMAIL })],
        },
      ]}
    />
  );
}
