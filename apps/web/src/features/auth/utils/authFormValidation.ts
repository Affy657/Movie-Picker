const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+$/;

const DISPLAY_NAME_MAX_LENGTH = 80;

function capitalized(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

export function displayNameFromEmail(email: string): string {
  const localPart = email.trim().split('@')[0]?.split('+')[0] ?? '';
  const words = localPart
    .split(/[._-]+/)
    .map((word) => word.replaceAll(/^\d+|\d+$/g, ''))
    .filter(Boolean)
    .map(capitalized);
  const name = words.length > 0 ? words.join(' ') : localPart;
  return name.slice(0, DISPLAY_NAME_MAX_LENGTH);
}

export function looksLikeEmail(raw: string): boolean {
  return EMAIL_SHAPE.test(raw.trim());
}
