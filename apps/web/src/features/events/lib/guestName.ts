type NamedParticipant = { pseudo: string; isGuest?: boolean };

function comparable(name: string): string {
  return name
    .normalize('NFD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase();
}

export function guestNamesake(
  participants: readonly NamedParticipant[],
  name: string
): string | null {
  const wanted = comparable(name);
  if (!wanted) return null;
  return participants.find((p) => p.isGuest && comparable(p.pseudo) === wanted)?.pseudo ?? null;
}

export function pseudoOnJoining(participants: readonly NamedParticipant[], name: string): string {
  const requested = name.trim();
  const taken = new Set(participants.map((p) => p.pseudo.toLowerCase()));
  if (!taken.has(requested.toLowerCase())) return requested;
  let rank = 2;
  while (taken.has(`${requested} ${rank}`.toLowerCase())) rank++;
  return `${requested} ${rank}`;
}
