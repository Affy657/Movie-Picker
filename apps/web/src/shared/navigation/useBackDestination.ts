import { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { t } from '@/shared/i18n';
import { previousPage, trailLabel } from './pageTrail';

export type BackFallback = { to: string; label: string };

export type BackDestination = {
  label: string;
  fromHistory: boolean;
  to: string;
  onClick: () => void;
};

function usePreviousPageLabel(): string | null {
  const { pathname } = useLocation();
  const previous = previousPage();
  if (!previous || previous.path === pathname) return null;
  return trailLabel(previous, t('nav.home'));
}

export function useBackDestination(fallback: BackFallback): BackDestination {
  const navigate = useNavigate();
  const previousLabel = usePreviousPageLabel();
  const fallbackTo = fallback.to;

  const onClick = useCallback(() => {
    if (previousLabel) {
      void navigate(-1);
      return;
    }
    void navigate(fallbackTo);
  }, [navigate, previousLabel, fallbackTo]);

  return {
    label: previousLabel ?? fallback.label,
    fromHistory: previousLabel !== null,
    to: fallbackTo,
    onClick,
  };
}
