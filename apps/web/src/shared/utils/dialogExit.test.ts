import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stubMatchMedia } from '@/test-utils/matchMedia';
import { restoreElementAnimate, stubElementAnimate } from '@/test-utils/motion';
import {
  cancelDialogExit,
  closeDialogWithExit,
  finishDialogExits,
  lingerRemovedDialog,
} from './dialogExit';

function openDialog() {
  const dialog = document.createElement('dialog');
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

describe('closeDialogWithExit', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    restoreElementAnimate();
    vi.unstubAllGlobals();
    document.body.replaceChildren();
  });

  it('plays the exit before closing the window', () => {
    stubElementAnimate();
    stubMatchMedia(false);
    const dialog = openDialog();

    closeDialogWithExit(dialog);

    expect(dialog.open).toBe(true);
    expect(dialog).toHaveAttribute('data-closing');
    dialog.dispatchEvent(new Event('animationend'));
    expect(dialog.open).toBe(false);
    expect(dialog).not.toHaveAttribute('data-closing');
  });

  it('closes anyway when the exit never reports its end', () => {
    stubElementAnimate();
    stubMatchMedia(false);
    const dialog = openDialog();

    closeDialogWithExit(dialog);
    vi.advanceTimersByTime(400);

    expect(dialog.open).toBe(false);
  });

  it('ignores the end of an animation inside the window', () => {
    stubElementAnimate();
    stubMatchMedia(false);
    const dialog = openDialog();
    const spinner = document.createElement('span');
    dialog.append(spinner);

    closeDialogWithExit(dialog);
    spinner.dispatchEvent(new Event('animationend', { bubbles: true }));

    expect(dialog.open).toBe(true);
  });

  it('closes at once under reduced motion', () => {
    stubElementAnimate();
    stubMatchMedia(true);
    const dialog = openDialog();

    closeDialogWithExit(dialog);

    expect(dialog.open).toBe(false);
    expect(dialog).not.toHaveAttribute('data-closing');
  });

  it('closes at once a sheet already dragged out of the screen', () => {
    stubElementAnimate();
    stubMatchMedia(false);
    const dialog = openDialog();
    dialog.dataset.exitDone = '';

    closeDialogWithExit(dialog);

    expect(dialog.open).toBe(false);
    expect(dialog).not.toHaveAttribute('data-exit-done');
  });

  it('keeps the window open when it is opened again during its exit', () => {
    stubElementAnimate();
    stubMatchMedia(false);
    const dialog = openDialog();

    closeDialogWithExit(dialog);
    cancelDialogExit(dialog);
    vi.advanceTimersByTime(400);

    expect(dialog.open).toBe(true);
    expect(dialog).not.toHaveAttribute('data-closing');
  });

  it('closes a leaving window at once when another one opens', () => {
    stubElementAnimate();
    stubMatchMedia(false);
    const dialog = openDialog();

    closeDialogWithExit(dialog);
    finishDialogExits();

    expect(dialog.open).toBe(false);
    expect(dialog).not.toHaveAttribute('data-closing');
  });

  it('closes every leaving window when another one opens', () => {
    stubElementAnimate();
    stubMatchMedia(false);
    const first = openDialog();
    const second = openDialog();

    closeDialogWithExit(first);
    closeDialogWithExit(second);
    finishDialogExits();

    expect(first.open).toBe(false);
    expect(second.open).toBe(false);
  });
});

describe('lingerRemovedDialog', () => {
  afterEach(() => {
    restoreElementAnimate();
    vi.unstubAllGlobals();
    document.body.replaceChildren();
  });

  it('plays the exit of a window whose page part went away', async () => {
    stubElementAnimate();
    stubMatchMedia(false);
    const dialog = openDialog();
    dialog.close();

    lingerRemovedDialog(dialog);
    dialog.remove();
    await Promise.resolve();

    expect(dialog.isConnected).toBe(true);
    expect(dialog.open).toBe(true);
    expect(dialog.inert).toBe(true);
    expect(dialog).toHaveAttribute('data-closing');
    dialog.dispatchEvent(new Event('close'));
    expect(dialog.isConnected).toBe(true);
    dialog.dispatchEvent(new Event('animationend'));
    expect(dialog.open).toBe(false);
    expect(dialog.isConnected).toBe(false);
  });

  it('leaves a window that stayed in the page alone', async () => {
    stubElementAnimate();
    stubMatchMedia(false);
    const dialog = openDialog();
    dialog.close();

    lingerRemovedDialog(dialog);
    await Promise.resolve();

    expect(dialog.open).toBe(false);
    expect(dialog).not.toHaveAttribute('data-closing');
  });

  it('lets a window opened in its place show at once', async () => {
    stubElementAnimate();
    stubMatchMedia(false);
    const dialog = openDialog();
    dialog.close();

    lingerRemovedDialog(dialog);
    dialog.remove();
    openDialog();
    await Promise.resolve();

    expect(dialog.isConnected).toBe(false);
  });

  it('leaves a sheet already swiped out of the screen alone', async () => {
    stubElementAnimate();
    stubMatchMedia(false);
    const dialog = openDialog();
    dialog.dataset.exitDone = '';
    dialog.close();

    lingerRemovedDialog(dialog);
    dialog.remove();
    await Promise.resolve();

    expect(dialog.isConnected).toBe(false);
  });

  it('does nothing when the device asks for less motion', async () => {
    stubElementAnimate();
    stubMatchMedia(true);
    const dialog = openDialog();
    dialog.close();

    lingerRemovedDialog(dialog);
    dialog.remove();
    await Promise.resolve();

    expect(dialog.isConnected).toBe(false);
  });
});
