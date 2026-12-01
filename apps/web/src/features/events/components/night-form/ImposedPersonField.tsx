import { useId, useState } from 'react';
import clsx from 'clsx';
import { X } from 'lucide-react';
import Avatar from '@/shared/components/Avatar';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useTranslation } from '@/shared/i18n';
import { pluralizeCount } from '@/shared/i18n/pluralizeCount';
import type { Person } from '@/features/events/api/peopleApi';
import { usePeopleSearch } from '@/features/events/hooks/usePeople';
import type { ImposedPerson } from '@/features/events/lib/imposedTheme';
import styles from './NightForm.module.css';

type PersonFace = Pick<Person, 'name' | 'profileUrl'>;

function PersonPhoto({ person }: Readonly<{ person: PersonFace }>) {
  return person.profileUrl ? (
    <img className={styles.personPhoto} src={person.profileUrl} alt="" aria-hidden="true" />
  ) : (
    <Avatar avatarId={null} pseudo={person.name} size="sm" />
  );
}

function PersonResults({
  query,
  onPick,
}: Readonly<{ query: string; onPick: (person: Person) => void }>) {
  const { t } = useTranslation();
  const { people, failed, settled } = usePeopleSearch(query);
  if (failed)
    return <p className={styles.personNote}>{t('events.imposedTheme.personUnavailable')}</p>;
  if (settled && people.length === 0)
    return <p className={styles.personNote}>{t('events.imposedTheme.personNone')}</p>;
  if (people.length === 0) return null;
  return (
    <ul className={styles.personResults}>
      {people.map((person) => (
        <li key={person.id}>
          <button type="button" className={styles.personResult} onClick={() => onPick(person)}>
            <PersonPhoto person={person} />
            <span className={styles.personText}>
              <span className={styles.personName}>{person.name}</span>
              <span className={styles.personDetail}>
                {[
                  t(
                    person.directs
                      ? 'events.imposedTheme.personDirects'
                      : 'events.imposedTheme.personActs'
                  ),
                  person.knownFor,
                ]
                  .filter(Boolean)
                  .join(', ')}
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function MatchCount({
  person,
  matches,
}: Readonly<{ person: ImposedPerson; matches: number | null }>) {
  const { t } = useTranslation();
  if (matches == null) return null;
  if (matches === 0)
    return (
      <p className={styles.yearError} role="alert">
        {t('events.imposedTheme.personNoMatch', { name: person.name })}
      </p>
    );
  return (
    <p className={styles.personNote}>
      {pluralizeCount(
        matches,
        'events.imposedTheme.personMatchesOne',
        'events.imposedTheme.personMatchesMany',
        t
      )}
    </p>
  );
}

type ImposedPersonFieldProps = {
  person: ImposedPerson | null;
  matches: number | null;
  onChange: (person: ImposedPerson | null) => void;
};

export default function ImposedPersonField({
  person,
  matches,
  onChange,
}: Readonly<ImposedPersonFieldProps>) {
  const { t } = useTranslation();
  const inputId = useId();
  const [query, setQuery] = useState('');

  const pick = (found: Person) => {
    setQuery('');
    onChange({
      id: found.id,
      name: found.name,
      profileUrl: found.profileUrl,
      directs: found.directs,
      movieIds: [],
      seriesIds: [],
    });
  };

  if (person) {
    return (
      <div className={styles.chipsFieldset}>
        <p className={styles.panelTitle}>{t('events.imposedTheme.personTitle')}</p>
        <span className={styles.personChip}>
          <PersonPhoto person={person} />
          <span className={styles.personName}>{person.name}</span>
          <span className={styles.personDetail}>
            {t(
              person.directs
                ? 'events.imposedTheme.personDirects'
                : 'events.imposedTheme.personActs'
            )}
          </span>
          <button
            type="button"
            className={styles.personRemove}
            aria-label={t('events.imposedTheme.personRemove', { name: person.name })}
            onClick={() => onChange(null)}
          >
            <X size={ICON_SIZE.sm} aria-hidden />
          </button>
        </span>
        <MatchCount person={person} matches={matches} />
      </div>
    );
  }

  return (
    <div className={styles.chipsFieldset}>
      <label className={styles.panelTitle} htmlFor={inputId}>
        {t('events.imposedTheme.personTitle')}
      </label>
      <input
        id={inputId}
        type="search"
        className={clsx('input', styles.personInput)}
        autoComplete="off"
        placeholder={t('events.imposedTheme.personSearch')}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <PersonResults query={query} onPick={pick} />
    </div>
  );
}
