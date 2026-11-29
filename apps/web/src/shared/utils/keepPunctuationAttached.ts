export function keepPunctuationAttached(text: string): string {
  return text.replace(/ ([:;!?»])/g, ' $1').replaceAll('« ', '« ');
}
