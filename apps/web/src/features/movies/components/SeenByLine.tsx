import { Eye } from 'lucide-react';
import AvatarStack, { type AvatarStackPerson } from '@/shared/components/AvatarStack';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useTranslation, type Translate } from '@/shared/i18n';
import styles from './SeenByLine.module.css';

export interface SeenByPerson extends AvatarStackPerson {
  name: string;
}

const NAMED = 3;

export function seenByNames(names: readonly string[], t: Translate): string {
  const [a = '', b = '', c = ''] = names;
  if (names.length <= 1) return a;
  if (names.length === 2) return t('movies.watchers.namesTwo', { a, b });
  if (names.length === NAMED) return t('movies.watchers.namesThree', { a, b, c });
  return t('movies.watchers.namesMany', { a, b, count: names.length - 2 });
}

export default function SeenByLine({
  people,
  friends = false,
  onOpen,
}: Readonly<{ people: readonly SeenByPerson[]; friends?: boolean; onOpen?: () => void }>) {
  const { t } = useTranslation();
  if (people.length === 0) return null;
  const names = seenByNames(
    people.map((person) => person.name),
    t
  );
  const label = t(friends ? 'movies.watchers.seenByFriends' : 'movies.watchers.seenBy', { names });
  const content = (
    <>
      <Eye size={ICON_SIZE.xs} aria-hidden className={styles.icon} />
      <AvatarStack people={people.map((person) => ({ ...person, pseudo: person.name }))} />
      <span className={styles.text}>{label}</span>
    </>
  );
  if (!onOpen) return <span className={styles.line}>{content}</span>;
  return (
    <button type="button" className={styles.button} onClick={onOpen}>
      {content}
    </button>
  );
}
