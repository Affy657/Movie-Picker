import { useId, useState } from 'react';
import Button from '@/shared/components/Button';
import { useTranslation } from '@/shared/i18n';
import apiChangelog from './generated/apiChangelog.json';
import { routeAnchor } from './apiReference';
import styles from './apiDocs.module.css';

interface FieldChange {
  schema: string;
  fields: string[];
}

interface ApiChange {
  version: string;
  date: string;
  addedRoutes: string[];
  removedRoutes: string[];
  addedFields: FieldChange[];
  removedFields: FieldChange[];
}

const CHANGES: readonly ApiChange[] = apiChangelog;
const LATEST_COUNT = 5;
const VERSION_PREFIX = '/api/v1';
const DATE_FORMAT = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' });

function shownRoute(route: string): string {
  const [method = '', path = ''] = route.split(' ');
  const shownPath = path.startsWith(`${VERSION_PREFIX}/`)
    ? path.slice(VERSION_PREFIX.length)
    : path;
  return `${method} ${shownPath}`;
}

function RouteList({
  title,
  routes,
  anchors,
}: Readonly<{ title: string; routes: string[]; anchors: ReadonlySet<string> }>) {
  const labelId = useId();
  if (routes.length === 0) return null;
  return (
    <div className={styles.changeBlock}>
      <span id={labelId} className={styles.reasonsLabel}>
        {title}
      </span>
      <ul className={styles.changeList} aria-labelledby={labelId}>
        {routes.map((route) => {
          const shown = shownRoute(route);
          const anchor = routeAnchor(shown);
          return (
            <li key={route}>
              {anchors.has(anchor) ? (
                <a className={styles.changeLink} href={`#${anchor}`}>
                  <code>{shown}</code>
                </a>
              ) : (
                <code className={styles.changeCode}>{shown}</code>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function FieldList({ title, changes }: Readonly<{ title: string; changes: FieldChange[] }>) {
  const labelId = useId();
  if (changes.length === 0) return null;
  return (
    <div className={styles.changeBlock}>
      <span id={labelId} className={styles.reasonsLabel}>
        {title}
      </span>
      <ul className={styles.changeList} aria-labelledby={labelId}>
        {changes.map((change) => (
          <li key={change.schema} className={styles.fieldChange}>
            <code className={styles.schemaName}>{change.schema}</code>{' '}
            {change.fields.map((field) => (
              <code key={field} className={styles.changeCode}>
                {field}
              </code>
            ))}
          </li>
        ))}
      </ul>
    </div>
  );
}

function VersionChanges({
  change,
  anchors,
}: Readonly<{ change: ApiChange; anchors: ReadonlySet<string> }>) {
  const { t } = useTranslation();
  return (
    <li className={styles.version}>
      <h3 className={styles.versionTitle}>
        {change.version}{' '}
        <time className={styles.note} dateTime={change.date}>
          {DATE_FORMAT.format(new Date(`${change.date}T00:00:00Z`))}
        </time>
      </h3>
      <RouteList
        title={t('apiDocs.changes.addedRoutes')}
        routes={change.addedRoutes}
        anchors={anchors}
      />
      <RouteList
        title={t('apiDocs.changes.removedRoutes')}
        routes={change.removedRoutes}
        anchors={anchors}
      />
      <FieldList title={t('apiDocs.changes.addedFields')} changes={change.addedFields} />
      <FieldList title={t('apiDocs.changes.removedFields')} changes={change.removedFields} />
    </li>
  );
}

export default function ApiChangelog({ anchors }: Readonly<{ anchors: ReadonlySet<string> }>) {
  const { t } = useTranslation();
  const titleId = useId();
  const [showingAll, setShowingAll] = useState(false);
  if (CHANGES.length === 0) return null;
  const shown = showingAll ? CHANGES : CHANGES.slice(0, LATEST_COUNT);
  return (
    <section className={styles.changes} aria-labelledby={titleId}>
      <h2 id={titleId} className={styles.groupTitle}>
        {t('apiDocs.changes.title')}
      </h2>
      <ol className={styles.versions}>
        {shown.map((change) => (
          <VersionChanges key={change.version} change={change} anchors={anchors} />
        ))}
      </ol>
      {CHANGES.length > LATEST_COUNT ? (
        <Button
          variant="secondary"
          size="sm"
          aria-expanded={showingAll}
          onClick={() => setShowingAll((current) => !current)}
        >
          {showingAll
            ? t('apiDocs.changes.showLatest')
            : t('apiDocs.changes.showAll', { count: CHANGES.length })}
        </Button>
      ) : null}
    </section>
  );
}
