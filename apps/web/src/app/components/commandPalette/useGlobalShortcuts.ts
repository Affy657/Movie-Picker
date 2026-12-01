import { useEffect, useRef } from 'react';

interface GlobalShortcuts {
  paletteOpen: boolean;
  onTogglePalette: () => void;
  onOpenHelp: () => void;
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || target.closest('input, textarea, select') !== null;
}

function isPaletteChord(event: KeyboardEvent): boolean {
  return (
    event.key.toLowerCase() === 'k' &&
    (event.metaKey || event.ctrlKey) &&
    !event.altKey &&
    !event.shiftKey
  );
}

function isBareKey(event: KeyboardEvent): boolean {
  return !event.metaKey && !event.ctrlKey && !event.altKey;
}

function anotherWindowIsOpen(): boolean {
  return document.querySelector('dialog[open]') !== null;
}

export function useGlobalShortcuts(shortcuts: GlobalShortcuts): void {
  const latest = useRef(shortcuts);
  latest.current = shortcuts;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || typeof event.key !== 'string') return;
      const { paletteOpen, onTogglePalette, onOpenHelp } = latest.current;
      if (isPaletteChord(event)) {
        if (!paletteOpen && anotherWindowIsOpen()) return;
        event.preventDefault();
        onTogglePalette();
        return;
      }
      if (paletteOpen || !isBareKey(event) || isTypingTarget(event.target)) return;
      if (anotherWindowIsOpen()) return;
      if (event.key === '/') {
        event.preventDefault();
        onTogglePalette();
      } else if (event.key === '?') {
        event.preventDefault();
        onOpenHelp();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);
}
