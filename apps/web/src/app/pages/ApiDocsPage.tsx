import '@/app/pages/apiDocs/apiDocsStrings';
import { useId, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { SearchX } from 'lucide-react';
import BackLink from '@/shared/components/BackLink';
import Dropdown from '@/shared/components/Dropdown';
import EmptyState from '@/shared/components/EmptyState';
import InlineError from '@/shared/components/InlineError';
import PageLayout from '@/shared/components/PageLayout';
import SearchField from '@/shared/components/SearchField';
import { Skeleton } from '@/shared/components/Skeleton';
import { buttonClass } from '@/shared/components/Button';
import { apiUrl } from '@/shared/api/client';
import { APP_VERSION } from '@/shared/appVersion';
import { usePageSeo } from '@/shared/hooks/usePageSeo';
import { useIsMobile } from '@/shared/hooks/useIsMobile';
import { useTranslation } from '@/shared/i18n';
import { pluralizeCount } from '@/shared/i18n/pluralizeCount';
import { SITE_URL } from '@/shared/seo/siteMeta';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { ROUTES } from '@/app/routes';
import { SOURCE_REPOSITORY_URL } from '@/app/pages/tech/externalProfiles';
import ApiChangelog from './apiDocs/ApiChangelog';
import ApiOperationRow from './apiDocs/ApiOperationRow';
import {
  buildApiReference,
  matchesQuery,
  SESSION_COOKIE,
  type ApiGroup,
  type ApiGroupId,
  type OpenApiDocument,
} from './apiDocs/apiReference';
import { PUBLISHED_CONTRACT_PATH, useApiContract } from './apiDocs/useApiContract';
import styles from './apiDocs/apiDocs.module.css';

const API_SOURCE_URL = `${SOURCE_REPOSITORY_URL}/tree/master/apps/api-dotnet`;

function Facts() {
  const { t } = useTranslation();
  const facts = [
    {
      key: 'baseUrl',
      term: t('apiDocs.facts.baseUrl'),
      code: apiUrl('/api/v1'),
      detail: undefined,
    },
    {
      key: 'authentication',
      term: t('apiDocs.facts.authentication'),
      code: SESSION_COOKIE,
      detail: t('apiDocs.facts.authenticationDetail'),
    },
    {
      key: 'errors',
      term: t('apiDocs.facts.errors'),
      code: 'ApiErrorResponse',
      detail: t('apiDocs.facts.errorsDetail'),
    },
    {
      key: 'rateLimits',
      term: t('apiDocs.facts.rateLimits'),
      code: '429',
      detail: t('apiDocs.facts.rateLimitsDetail'),
    },
  ];
  return (
    <dl className={styles.facts} aria-label={t('apiDocs.factsLabel')}>
      {facts.map((fact) => (
        <div key={fact.key} className={styles.fact}>
          <dt className={styles.factTerm}>{fact.term}</dt>
          <dd className={styles.factDetail}>
            <code className={styles.factCode}>{fact.code}</code>
            {fact.detail ? <span>{fact.detail}</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function groupOptionLabel(name: string, count: number): string {
  return `${name} (${count})`;
}

function GroupSection({
  title,
  operations,
  schemas,
  openAnchor,
  onToggle,
}: Readonly<{
  title: string;
  operations: ApiGroup['operations'];
  schemas: OpenApiDocument['components']['schemas'];
  openAnchor: string;
  onToggle: (anchor: string) => void;
}>) {
  const { t } = useTranslation();
  return (
    <section className={styles.group} aria-label={title}>
      <div className={styles.groupHead}>
        <h2 className={styles.groupTitle}>{title}</h2>
        <span className={styles.note}>
          {pluralizeCount(operations.length, 'apiDocs.routesOne', 'apiDocs.routesMany', t)}
        </span>
      </div>
      <ul className={styles.operations}>
        {operations.map((operation) => (
          <ApiOperationRow
            key={operation.key}
            operation={operation}
            schemas={schemas}
            open={operation.anchor === openAnchor}
            onToggle={onToggle}
          />
        ))}
      </ul>
    </section>
  );
}

function groupOfAnchor(groups: ApiGroup[], anchor: string): ApiGroupId | undefined {
  return groups.find((group) => group.operations.some((operation) => operation.anchor === anchor))
    ?.id;
}

function useOpenRoute(groups: ApiGroup[]) {
  const { hash } = useLocation();
  const navigate = useNavigate();
  const openAnchor = hash.slice(1);
  const [selected, setSelected] = useState<ApiGroupId>(
    () => groupOfAnchor(groups, openAnchor) ?? groups[0]?.id ?? 'nights'
  );
  const [followedAnchor, setFollowedAnchor] = useState(openAnchor);
  if (followedAnchor !== openAnchor) {
    setFollowedAnchor(openAnchor);
    const group = groupOfAnchor(groups, openAnchor);
    if (group) setSelected(group);
  }
  const toggle = (anchor: string) => {
    void navigate({ hash: anchor === openAnchor ? '' : anchor });
  };
  const selectGroup = (group: ApiGroupId) => {
    setSelected(group);
    if (openAnchor && groupOfAnchor(groups, openAnchor) !== group) {
      void navigate({ hash: '' }, { replace: true });
    }
  };
  return { openAnchor, selected, selectGroup, toggle };
}

function Reference({ contract }: Readonly<{ contract: OpenApiDocument }>) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const pickerLabelId = useId();
  const groups = useMemo(() => buildApiReference(contract), [contract]);
  const anchors = useMemo(
    () => new Set(groups.flatMap((group) => group.operations.map((operation) => operation.anchor))),
    [groups]
  );
  const { openAnchor, selected, selectGroup, toggle } = useOpenRoute(groups);
  const [query, setQuery] = useState('');
  const schemas = contract.components.schemas;
  const searching = query.trim().length > 0;
  const matches = groups
    .map((group) => ({
      ...group,
      operations: group.operations.filter((operation) => matchesQuery(operation, query)),
    }))
    .filter((group) => group.operations.length > 0);
  const current = groups.find((group) => group.id === selected);

  const search = (
    <SearchField
      value={query}
      onChange={setQuery}
      placeholder={t('apiDocs.searchPlaceholder')}
      ariaLabel={t('apiDocs.searchLabel')}
    />
  );

  return (
    <div className={styles.reference}>
      <div className={styles.sidebar}>
        {search}
        {isMobile ? (
          <div className={styles.groupPicker}>
            <span className={styles.sidebarLabel} id={pickerLabelId}>
              {t('apiDocs.groupLabel')}
            </span>
            <Dropdown
              ariaLabelledBy={pickerLabelId}
              value={selected}
              onChange={selectGroup}
              options={groups.map((group) => ({
                value: group.id,
                label: groupOptionLabel(t(`apiDocs.groups.${group.id}`), group.operations.length),
              }))}
            />
          </div>
        ) : (
          <nav aria-label={t('apiDocs.groupsLabel')}>
            <ul className={styles.groupList}>
              {groups.map((group) => (
                <li key={group.id}>
                  <button
                    type="button"
                    className={styles.groupButton}
                    aria-pressed={!searching && group.id === selected}
                    onClick={() => {
                      setQuery('');
                      selectGroup(group.id);
                    }}
                  >
                    <span>{t(`apiDocs.groups.${group.id}`)}</span>{' '}
                    <span className={styles.groupCount}>{group.operations.length}</span>
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>
      <div className={styles.main}>
        {searching ? (
          <>
            <h2 className={styles.groupTitle}>{t('apiDocs.searchResultsTitle')}</h2>
            {matches.length === 0 ? (
              <EmptyState
                compact
                icon={<SearchX size={ICON_SIZE.lg} />}
                message={t('apiDocs.noResults', { query: query.trim() })}
              />
            ) : (
              matches.map((group) => (
                <GroupSection
                  key={group.id}
                  title={t(`apiDocs.groups.${group.id}`)}
                  operations={group.operations}
                  schemas={schemas}
                  openAnchor={openAnchor}
                  onToggle={toggle}
                />
              ))
            )}
          </>
        ) : null}
        {!searching && current ? (
          <GroupSection
            title={t(`apiDocs.groups.${current.id}`)}
            operations={current.operations}
            schemas={schemas}
            openAnchor={openAnchor}
            onToggle={toggle}
          />
        ) : null}
        <ApiChangelog anchors={anchors} />
      </div>
    </div>
  );
}

export default function ApiDocsPage() {
  const { t } = useTranslation();
  const contract = useApiContract();

  usePageSeo({
    title: t('common.pageTitle', { segment: t('apiDocs.seoTitle') }),
    description: t('apiDocs.seoDescription'),
    canonical: `${SITE_URL}${ROUTES.apiDocs}`,
  });

  return (
    <PageLayout className={styles.page}>
      <div lang="en" className={styles.content}>
        <header className={styles.hero}>
          <BackLink to={ROUTES.tech}>{t('apiDocs.backToTech')}</BackLink>
          <p className={styles.overline}>{t('apiDocs.overline')}</p>
          <h1 className={styles.title}>{t('apiDocs.title')}</h1>
          <p className={styles.lead}>{t('apiDocs.lead', { version: APP_VERSION })}</p>
          <div className={styles.actions}>
            <a
              className={buttonClass({ variant: 'primary' })}
              href={PUBLISHED_CONTRACT_PATH}
              download
            >
              {t('apiDocs.downloadContract')}
            </a>
            <a
              className={buttonClass({ variant: 'secondary' })}
              href={API_SOURCE_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t('apiDocs.sourceAria')}
            >
              {t('apiDocs.source')}
            </a>
          </div>
          <Facts />
        </header>
        {contract.data ? <Reference contract={contract.data} /> : null}
        {contract.isPending ? <Skeleton variant="block" height="24rem" /> : null}
        {contract.isError ? (
          <InlineError
            message={t('apiDocs.loadError')}
            retryLabel={t('apiDocs.retry')}
            onRetry={() => {
              void contract.refetch();
            }}
          />
        ) : null}
      </div>
    </PageLayout>
  );
}
