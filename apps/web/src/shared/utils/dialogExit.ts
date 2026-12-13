import { motionAllowed } from './motion';

export const DIALOG_EXIT_MS = 320;
interface PendingExit {
  stop: () => void;
  finish: () => void;
}

const pendingExits = new Map<HTMLDialogElement, PendingExit>();

export function cancelDialogExit(dialog: HTMLDialogElement): void {
  pendingExits.get(dialog)?.stop();
}

export function finishDialogExits(): void {
  for (const exit of [...pendingExits.values()]) exit.finish();
}

export function closeDialogWithExit(dialog: HTMLDialogElement): void {
  if (pendingExits.has(dialog)) return;
  const alreadyOut = dialog.dataset.exitDone !== undefined;
  delete dialog.dataset.exitDone;
  if (alreadyOut || !motionAllowed()) {
    dialog.close();
    return;
  }
  const stop = () => {
    globalThis.clearTimeout(timer);
    dialog.removeEventListener('animationend', onEnd);
    delete dialog.dataset.closing;
    pendingExits.delete(dialog);
  };
  const finish = () => {
    stop();
    dialog.close();
  };
  const onEnd = (event: Event) => {
    if (event.target === dialog) finish();
  };
  const timer = globalThis.setTimeout(finish, DIALOG_EXIT_MS);
  dialog.addEventListener('animationend', onEnd);
  dialog.dataset.closing = '';
  pendingExits.set(dialog, { stop, finish });
}
