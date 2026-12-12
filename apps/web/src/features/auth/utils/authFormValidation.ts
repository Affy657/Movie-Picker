const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+$/;

const DISPLAY_NAME_MAX_LENGTH = 80;

function capitalized(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function isDigit(character: string | undefined): boolean {
  return character !== undefined && character >= '0' && character <= '9';
}

function withoutEdgeDigits(word: string): string {
  let start = 0;
  let end = word.length;
  while (start < end && isDigit(word[start])) start += 1;
  while (end > start && isDigit(word[end - 1])) end -= 1;
  return word.slice(start, end);
}

export function displayNameFromEmail(email: string): string {
  const localPart = email.trim().split('@')[0]?.split('+')[0] ?? '';
  const words = localPart
    .split(/[._-]+/)
    .map(withoutEdgeDigits)
    .filter(Boolean)
    .map(capitalized);
  const name = words.length > 0 ? words.join(' ') : localPart;
  return name.slice(0, DISPLAY_NAME_MAX_LENGTH);
}

export function looksLikeEmail(raw: string): boolean {
  return EMAIL_SHAPE.test(raw.trim());
}
