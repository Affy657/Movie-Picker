import { useEffect } from 'react';
import { useLocation } from 'react-router';
import { recordCurrentPage, watchPageTrail } from './pageTrail';

export function usePageTrail(): void {
  const { key } = useLocation();

  useEffect(() => watchPageTrail(), []);

  useEffect(() => {
    recordCurrentPage();
  }, [key]);
}
