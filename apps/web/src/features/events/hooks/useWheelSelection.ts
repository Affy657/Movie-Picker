import { useCallback, useEffect, useState } from 'react';

type WheelSelection = 'none' | 'manual' | 'removal';

export function useWheelSelection() {
  const [selection, setSelection] = useState<WheelSelection>('none');
  const endSelection = useCallback(() => setSelection('none'), []);
  const enterManualMode = useCallback(() => setSelection('manual'), []);
  const enterRemovalMode = useCallback(() => setSelection('removal'), []);
  const cancelManualMode = useCallback(
    () => setSelection((current) => (current === 'manual' ? 'none' : current)),
    []
  );
  const cancelRemovalMode = useCallback(
    () => setSelection((current) => (current === 'removal' ? 'none' : current)),
    []
  );
  const selecting = selection !== 'none';

  useEffect(() => {
    if (!selecting) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') endSelection();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selecting, endSelection]);

  return {
    manualMode: selection === 'manual',
    removalMode: selection === 'removal',
    selecting,
    endSelection,
    enterManualMode,
    cancelManualMode,
    enterRemovalMode,
    cancelRemovalMode,
  };
}
