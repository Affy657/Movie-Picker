import { useEffect, useState } from 'react';
import { DIALOG_EXIT_MS } from '@/shared/utils/dialogExit';
import { motionAllowed } from '@/shared/utils/motion';

export function useLingeringOpen(open: boolean, lingerMs = DIALOG_EXIT_MS): boolean {
  const [lingering, setLingering] = useState(open);
  if (open && !lingering) setLingering(true);

  useEffect(() => {
    if (open || !lingering) return;
    if (!motionAllowed()) {
      setLingering(false);
      return;
    }
    const timer = globalThis.setTimeout(() => setLingering(false), lingerMs);
    return () => globalThis.clearTimeout(timer);
  }, [open, lingering, lingerMs]);

  return open || (lingering && motionAllowed());
}
