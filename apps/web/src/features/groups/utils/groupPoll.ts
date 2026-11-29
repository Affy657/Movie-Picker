import type { GroupPoll, GroupPollChoice, GroupPollSlot } from '@/features/groups/api/groupsApi';

export type SlotTally = Record<GroupPollChoice, number>;

export function slotTally(slot: GroupPollSlot): SlotTally {
  const tally: SlotTally = { available: 0, maybe: 0, unavailable: 0 };
  for (const answer of slot.answers) tally[answer.choice] += 1;
  return tally;
}

export function answerOf(
  slot: GroupPollSlot,
  viewerId: string | undefined
): GroupPollChoice | null {
  return slot.answers.find((answer) => answer.userId === viewerId)?.choice ?? null;
}

export function peopleWho(slot: GroupPollSlot, choice: GroupPollChoice): string[] {
  return slot.answers.filter((answer) => answer.choice === choice).map((answer) => answer.userId);
}

export function respondentIds(poll: GroupPoll): Set<string> {
  return new Set(poll.slots.flatMap((slot) => slot.answers.map((answer) => answer.userId)));
}

function rank(tally: SlotTally): [number, number] {
  return [tally.available, tally.maybe];
}

export function bestSlotIds(poll: GroupPoll): Set<string> {
  const open = poll.slots.filter((slot) => !slot.hasStarted);
  let best: [number, number] = [0, 0];
  for (const slot of open) {
    const [available, maybe] = rank(slotTally(slot));
    if (available > best[0] || (available === best[0] && maybe > best[1]))
      best = [available, maybe];
  }
  if (best[0] === 0 && best[1] === 0) return new Set();
  return new Set(
    open
      .filter((slot) => {
        const [available, maybe] = rank(slotTally(slot));
        return available === best[0] && maybe === best[1];
      })
      .map((slot) => slot.id)
  );
}
