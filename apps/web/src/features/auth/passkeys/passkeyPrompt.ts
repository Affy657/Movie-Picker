import type { UserProfile } from '@/features/auth/types';
import { passkeysSupported } from '@/features/auth/passkeys/webauthn';

export function passkeyPromptDue(
  user: UserProfile | null | undefined,
  now: Date = new Date()
): boolean {
  if (!user || user.passkeyCount > 0 || !passkeysSupported()) return false;
  const snoozedUntil = user.passkeyPromptSnoozedUntil;
  return !snoozedUntil || new Date(snoozedUntil).getTime() <= now.getTime();
}
