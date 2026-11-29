import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';

function carries(state: unknown, flag: string): state is Record<string, unknown> {
  return typeof state === 'object' && state !== null && flag in state;
}

export function useArrivalFlag(flag: string): boolean {
  const location = useLocation();
  const navigate = useNavigate();
  const { pathname, search, hash, state } = location;
  const [arrival] = useState(() => carries(state, flag));

  useEffect(() => {
    if (!carries(state, flag)) return;
    const kept = Object.entries(state).filter(([key]) => key !== flag);
    void navigate(
      { pathname, search, hash },
      { replace: true, state: kept.length > 0 ? Object.fromEntries(kept) : null }
    );
  }, [flag, pathname, search, hash, state, navigate]);

  return arrival;
}
