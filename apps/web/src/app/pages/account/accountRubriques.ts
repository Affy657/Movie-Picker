import { Bell, Database, EyeOff, Link2, Palette, Shield, User } from 'lucide-react';
import type { ComponentType } from 'react';
import { ROUTES } from '@/app/routes';
import type { TranslationKey } from '@/shared/i18n';
import type { UserProfile } from '@/features/auth/types';

export interface AccountRubrique {
  key: 'profil' | 'apparence' | 'notifications' | 'contenu' | 'securite' | 'letterboxd' | 'donnees';
  to: string;
  icon: ComponentType<{ size?: number; 'aria-hidden'?: boolean; className?: string }>;
  labelKey: TranslationKey;
}

export const ACCOUNT_RUBRIQUES: readonly AccountRubrique[] = [
  { key: 'profil', to: ROUTES.accountProfile, icon: User, labelKey: 'auth.account.profileTitle' },
  {
    key: 'apparence',
    to: ROUTES.accountAppearance,
    icon: Palette,
    labelKey: 'auth.account.appearanceTitle',
  },
  {
    key: 'notifications',
    to: ROUTES.accountNotifications,
    icon: Bell,
    labelKey: 'notifications.title',
  },
  {
    key: 'contenu',
    to: ROUTES.accountSensitiveContent,
    icon: EyeOff,
    labelKey: 'auth.account.sensitiveContentTitle',
  },
  {
    key: 'securite',
    to: ROUTES.accountSecurity,
    icon: Shield,
    labelKey: 'auth.account.securityTitle',
  },
  {
    key: 'letterboxd',
    to: ROUTES.accountLetterboxd,
    icon: Link2,
    labelKey: 'auth.account.letterboxdTitle',
  },
  { key: 'donnees', to: ROUTES.accountData, icon: Database, labelKey: 'auth.account.dataTitle' },
] as const;

export function rubriqueNeedsAttention(key: AccountRubrique['key'], user: UserProfile): boolean {
  if (key === 'letterboxd') return user.letterboxdPendingReconciliationCount > 0;
  if (key === 'securite') return user.emailVerifiedAt === null;
  return false;
}
