import { useCallback, useEffect, useId, useRef, useState, type RefObject } from 'react';
import { Check } from 'lucide-react';
import { useTranslation } from '@/shared/i18n';
import Chip from '@/shared/components/Chip';
import { ChoiceCard, ChoiceGroup } from '@/shared/components/ChoiceCard';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { avatarUrl } from '@/shared/utils/avatar';
import { AVATAR_UNIVERSES, type AvatarUniverseKey } from '@/shared/utils/avatarCharacters';
import pickerStyles from './AvatarPickerModal.module.css';
import styles from './AvatarCharactersPanel.module.css';

const PORTRAIT_PX = 56;
const REDUCE_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const SCROLLABLE = /auto|scroll/;
const FIRST_UNIVERSE = AVATAR_UNIVERSES[0]?.key;
const LAST_UNIVERSE = AVATAR_UNIVERSES.at(-1)?.key;

type Props = {
  selectedAvatarId: string;
  onBrowse: (id: string) => void;
  onSelect: (id: string) => void;
  withShortcuts?: boolean;
};

function scrollBehavior(): ScrollBehavior {
  return window.matchMedia?.(REDUCE_MOTION_QUERY)?.matches ? 'auto' : 'smooth';
}

function universeOf(avatarId: string): AvatarUniverseKey | undefined {
  return AVATAR_UNIVERSES.find((universe) => (universe.ids as readonly string[]).includes(avatarId))
    ?.key;
}

function scrollParentOf(element: HTMLElement | null): HTMLElement | null {
  for (let node = element?.parentElement; node; node = node.parentElement) {
    if (SCROLLABLE.test(getComputedStyle(node).overflowY)) return node;
  }
  return null;
}

function universeAt(
  sections: Map<AvatarUniverseKey, HTMLElement>,
  scroller: HTMLElement,
  line: number
): AvatarUniverseKey | undefined {
  if (scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1) {
    return LAST_UNIVERSE;
  }
  let current = FIRST_UNIVERSE;
  for (const { key } of AVATAR_UNIVERSES) {
    const top = sections.get(key)?.getBoundingClientRect().top;
    if (top !== undefined && top <= line) current = key;
  }
  return current;
}

function useUniverseInView(
  sections: Map<AvatarUniverseKey, HTMLElement>,
  shortcutsRef: RefObject<HTMLElement | null>
) {
  const [inView, setInView] = useState<AvatarUniverseKey | undefined>(FIRST_UNIVERSE);
  const pinned = useRef<AvatarUniverseKey | null>(null);

  useEffect(() => {
    const shortcuts = shortcutsRef.current;
    const scroller = scrollParentOf(shortcuts);
    if (!shortcuts || !scroller) return;
    const follow = () => {
      if (pinned.current) return;
      setInView(universeAt(sections, scroller, shortcuts.getBoundingClientRect().bottom + 1));
    };
    const release = () => {
      pinned.current = null;
    };
    const userScrollEvents = ['wheel', 'touchstart', 'keydown'] as const;
    scroller.addEventListener('scroll', follow, { passive: true });
    for (const type of userScrollEvents) {
      scroller.addEventListener(type, release, { passive: true });
    }
    return () => {
      scroller.removeEventListener('scroll', follow);
      for (const type of userScrollEvents) scroller.removeEventListener(type, release);
    };
  }, [sections, shortcutsRef]);

  const pin = useCallback((key: AvatarUniverseKey) => {
    pinned.current = key;
    setInView(key);
  }, []);

  return { inView, pin };
}

export default function AvatarCharactersPanel({
  selectedAvatarId,
  onBrowse,
  onSelect,
  withShortcuts = true,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const idBase = useId();
  const [sections] = useState(() => new Map<AvatarUniverseKey, HTMLElement>());
  const shortcutsRef = useRef<HTMLElement>(null);
  const { inView, pin } = useUniverseInView(sections, shortcutsRef);

  useEffect(() => {
    const shortcuts = shortcutsRef.current;
    const index = AVATAR_UNIVERSES.findIndex((universe) => universe.key === inView);
    const chip = shortcuts?.querySelectorAll<HTMLElement>('button')[index];
    if (!shortcuts || !chip) return;
    shortcuts.scrollLeft = chip.offsetLeft - (shortcuts.clientWidth - chip.offsetWidth) / 2;
  }, [inView]);

  const goTo = useCallback(
    (key: AvatarUniverseKey, behavior: ScrollBehavior) => {
      pin(key);
      sections.get(key)?.scrollIntoView?.({ behavior, block: 'start' });
    },
    [pin, sections]
  );

  const [openingUniverse] = useState(() => universeOf(selectedAvatarId));

  useEffect(() => {
    if (!openingUniverse || !withShortcuts) return;
    const frame = requestAnimationFrame(() => goTo(openingUniverse, 'auto'));
    return () => cancelAnimationFrame(frame);
  }, [goTo, openingUniverse, withShortcuts]);

  return (
    <>
      {withShortcuts && (
        <nav
          ref={shortcutsRef}
          aria-label={t('auth.account.avatarUniverseShortcutsAriaLabel')}
          className={styles.shortcuts}
        >
          {AVATAR_UNIVERSES.map((universe) => (
            <Chip
              key={universe.key}
              selected={universe.key === inView}
              onClick={() => goTo(universe.key, scrollBehavior())}
            >
              {t(`auth.account.avatarUniverses.${universe.key}`)}
            </Chip>
          ))}
        </nav>
      )}

      <ChoiceGroup
        value={selectedAvatarId}
        onChange={onBrowse}
        onSelect={onSelect}
        ariaLabel={t('auth.account.avatarLabel')}
        className={styles.universes}
      >
        {AVATAR_UNIVERSES.map((universe) => {
          const universeName = t(`auth.account.avatarUniverses.${universe.key}`);
          const headingId = `${idBase}-${universe.key}`;
          return (
            <section
              key={universe.key}
              aria-labelledby={headingId}
              className={styles.universe}
              ref={(element) => {
                if (element) sections.set(universe.key, element);
                else sections.delete(universe.key);
              }}
            >
              <h3 id={headingId} className={styles.universeTitle}>
                {universeName}
              </h3>
              <div className={styles.grid}>
                {universe.ids.map((id) => (
                  <ChoiceCard
                    key={id}
                    value={id}
                    layout="tile"
                    ariaLabel={t('auth.account.avatarCharacterAriaLabel', {
                      name: t(`auth.account.avatarCharacters.${id}`),
                      universe: universeName,
                    })}
                  >
                    <img
                      src={avatarUrl(id)}
                      alt=""
                      aria-hidden="true"
                      width={PORTRAIT_PX}
                      height={PORTRAIT_PX}
                      loading="lazy"
                      decoding="async"
                      className={styles.portrait}
                    />
                    {id === selectedAvatarId && (
                      <Check size={ICON_SIZE.md} className={pickerStyles.check} aria-hidden />
                    )}
                  </ChoiceCard>
                ))}
              </div>
            </section>
          );
        })}
      </ChoiceGroup>
    </>
  );
}
