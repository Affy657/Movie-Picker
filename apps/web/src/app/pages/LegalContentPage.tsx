import { Fragment, useEffect, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import PageLayout from '@/shared/components/PageLayout';
import { usePageSeo } from '@/shared/hooks/usePageSeo';
import { pageTitle } from '@/shared/hooks/useDocumentTitle';
import { useTranslation } from '@/shared/i18n';
import { ROUTES } from '@/app/routes';
import { SUPPORT_EMAIL } from '@/shared/support/supportMailto';
import styles from './ContentPage.module.css';
import { buttonClass } from '@/shared/components/Button';

function withMailtoLinks(body: string): ReactNode {
  const parts = body.split(SUPPORT_EMAIL);
  if (parts.length === 1) return body;
  return parts.map((part, index) => (
    <Fragment key={`${index}-${part.slice(0, 12)}`}>
      {index > 0 ? <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> : null}
      {part}
    </Fragment>
  ));
}

export type LegalSection = {
  id?: string;
  title: string;
  body: string;
  items?: readonly string[];
  numbered?: boolean;
  closing?: readonly string[];
  source?: { label: string; href: string };
};

function SectionItems({ section }: Readonly<{ section: LegalSection }>) {
  if (!section.items) return null;
  const List = section.numbered ? 'ol' : 'ul';
  return (
    <List className={styles.sectionList}>
      {section.items.map((item) => (
        <li key={item.slice(0, 24)}>{withMailtoLinks(item)}</li>
      ))}
    </List>
  );
}

type LegalContentPageProps = {
  heading: string;
  intro: string;
  canonical: string;
  updatedAt: string;
  sections: readonly LegalSection[];
};

export default function LegalContentPage({
  heading,
  intro,
  canonical,
  updatedAt,
  sections,
}: Readonly<LegalContentPageProps>) {
  const { t } = useTranslation();
  const { hash } = useLocation();
  usePageSeo({
    title: pageTitle(heading),
    description: intro,
    canonical,
    noindex: true,
  });

  useEffect(() => {
    if (hash.length > 1) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);

  return (
    <PageLayout className={styles.layout}>
      <h1 className={styles.title}>{heading}</h1>
      <p className={styles.intro}>{intro}</p>
      <p className={styles.updatedAt}>{t('legal.updatedAt', { date: updatedAt })}</p>
      {sections.map((section) => (
        <section key={section.title} id={section.id} className={styles.section}>
          <h2 className={styles.sectionTitle}>{section.title}</h2>
          <p>{withMailtoLinks(section.body)}</p>
          <SectionItems section={section} />
          {section.closing?.map((paragraph) => (
            <p key={paragraph.slice(0, 24)}>{withMailtoLinks(paragraph)}</p>
          ))}
          {section.source ? (
            <p>
              <a href={section.source.href} target="_blank" rel="noreferrer noopener">
                {section.source.label}
              </a>
            </p>
          ) : null}
        </section>
      ))}
      <Link to={ROUTES.home} className={buttonClass({ className: styles.backLink })}>
        {t('legal.backToApp')}
      </Link>
    </PageLayout>
  );
}
