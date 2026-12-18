import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AvatarPickerModal from '@/features/auth/components/AvatarPickerModal';
import modalStyles from '@/shared/components/Modal.module.css';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { ApiError } from '@/shared/api/apiError';
import {
  AvatarPhotoFileRejection,
  loadAvatarPhoto,
  renderAvatarPhoto,
} from '@/features/auth/utils/avatarPhotoFile';

vi.mock('@/features/auth/hooks/useAvatarFrames', () => ({
  useAvatarFrames: () => ({ isPending: true, isError: false, data: undefined, refetch: vi.fn() }),
  useChooseAvatarFrame: () => ({ mutateAsync: vi.fn() }),
}));

vi.mock('@/features/auth/utils/avatarPhotoFile', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/auth/utils/avatarPhotoFile')>();
  return { ...actual, loadAvatarPhoto: vi.fn(), renderAvatarPhoto: vi.fn() };
});

const PHOTO_ID = 'photo:0123456789abcdef0123456789abcdef';

beforeEach(() => {
  vi.mocked(loadAvatarPhoto).mockReset();
  vi.mocked(renderAvatarPhoto).mockReset();
  vi.mocked(loadAvatarPhoto).mockImplementation(async () => ({
    image: document.createElement('img'),
    url: 'blob:photo',
    width: 800,
    height: 600,
  }));
  vi.mocked(renderAvatarPhoto).mockResolvedValue(new Blob(['webp'], { type: 'image/webp' }));
});

type Overrides = Partial<React.ComponentProps<typeof AvatarPickerModal>>;

function renderPicker(overrides: Overrides = {}) {
  const props = {
    open: true,
    currentAvatarId: '',
    photoAvatarId: null,
    generatedAvatarId: '',
    onSelect: vi.fn().mockResolvedValue(undefined),
    onUploadPhoto: vi.fn().mockResolvedValue(undefined),
    onDeletePhoto: vi.fn().mockResolvedValue(undefined),
    onClose: vi.fn(),
    ...overrides,
  };
  render(
    <AppTestProviders>
      <AvatarPickerModal {...props} />
    </AppTestProviders>
  );
  return props;
}

function renderPhotoTab(overrides: Overrides = {}) {
  const props = renderPicker(overrides);
  fireEvent.click(screen.getByRole('tab', { name: 'Ma photo' }));
  return props;
}

function jpeg(name = 'photo.jpg', bytes = 2048, type = 'image/jpeg') {
  return new File([new Uint8Array(bytes)], name, { type });
}

async function choose(file: File) {
  fireEvent.change(screen.getByTestId('avatar-photo-input'), { target: { files: [file] } });
  await waitFor(() => expect(loadAvatarPhoto).toHaveBeenCalled());
}

describe('AvatarPickerModal, photo tab', () => {
  it('puts the characters first, then the photo', () => {
    renderPicker();

    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Personnages',
      'Ma photo',
      'Cadre',
    ]);
  });

  it('shows the frames on their own tab, around the current avatar', async () => {
    const user = userEvent.setup();
    renderPicker({ currentAvatarId: 'bolt', pseudo: 'Léa', currentFrame: 'flame' });

    await user.click(screen.getByRole('tab', { name: 'Cadre' }));

    const preview = screen.getByTestId('avatar-frame-preview');
    expect(preview.querySelector('[data-frame]')).toHaveAttribute('data-frame', 'flame');
    expect(within(preview).getByText('Flamme')).toBeInTheDocument();
  });

  it('opens on the photo tab when the photo is the avatar', () => {
    renderPicker({ currentAvatarId: PHOTO_ID, photoAvatarId: PHOTO_ID });

    expect(screen.getByRole('tab', { name: 'Ma photo' })).toHaveAttribute('aria-selected', 'true');
  });

  it('offers to add a photo on the photo tab', () => {
    renderPhotoTab();

    expect(screen.getByText('Ajoutez votre photo')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Choisir une photo' })).toBeInTheDocument();
  });

  it('opens the crop step once a photo is chosen', async () => {
    renderPhotoTab();

    await choose(jpeg());

    expect(await screen.findByRole('heading', { name: 'Recadrer la photo' })).toBeInTheDocument();
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(
      screen.getByText('Faites glisser la photo pour la placer dans le cercle.')
    ).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: 'Zoom' })).toBeInTheDocument();
  });

  it('lets the crop step scroll under its title on a short screen', async () => {
    renderPhotoTab();

    await choose(jpeg());
    await screen.findByRole('heading', { name: 'Recadrer la photo' });

    expect(screen.getByRole('dialog', { name: 'Recadrer la photo' })).toHaveClass(
      modalStyles.column!
    );
    const body = screen.getByRole('slider', { name: 'Zoom' }).closest(`.${modalStyles.body}`);
    expect(body).not.toBeNull();
    expect(body).not.toContainElement(screen.getByRole('heading', { name: 'Recadrer la photo' }));
  });

  it('refuses a file over 10 MB before reading it', async () => {
    renderPhotoTab();

    fireEvent.change(screen.getByTestId('avatar-photo-input'), {
      target: { files: [jpeg('big.jpg', 10 * 1024 * 1024 + 1)] },
    });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Cette image dépasse 10 Mo. Choisissez-en une plus légère.'
    );
    expect(loadAvatarPhoto).not.toHaveBeenCalled();
  });

  it('refuses an unsupported format', async () => {
    renderPhotoTab();

    fireEvent.change(screen.getByTestId('avatar-photo-input'), {
      target: { files: [jpeg('anim.gif', 2048, 'image/gif')] },
    });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Ce format n’est pas pris en charge. Choisissez une image JPEG, PNG ou WebP.'
    );
  });

  it('refuses a photo that is too small', async () => {
    vi.mocked(loadAvatarPhoto).mockRejectedValue(new AvatarPhotoFileRejection('tooSmall'));
    renderPhotoTab();

    await choose(jpeg());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Cette image est trop petite. Choisissez-en une d’au moins 128 pixels de côté.'
    );
  });

  it('accepts a dropped image', async () => {
    renderPhotoTab();

    fireEvent.drop(screen.getByTestId('avatar-photo-dropzone'), {
      dataTransfer: { files: [jpeg()] },
    });

    expect(await screen.findByRole('heading', { name: 'Recadrer la photo' })).toBeInTheDocument();
  });

  it('keeps the app open when an image is dropped outside the drop zone', () => {
    renderPhotoTab();

    const title = screen.getByRole('heading', { name: 'Avatar' });
    const dragOverKept = fireEvent.dragOver(title, { dataTransfer: { files: [jpeg()] } });
    const dropKept = fireEvent.drop(title, { dataTransfer: { files: [jpeg()] } });

    expect(dragOverKept).toBe(false);
    expect(dropKept).toBe(false);
  });

  it('cancelling the crop changes nothing', async () => {
    const props = renderPhotoTab();
    await choose(jpeg());

    await userEvent.click(await screen.findByRole('button', { name: 'Annuler' }));

    expect(screen.getByRole('tab', { name: 'Ma photo' })).toBeInTheDocument();
    expect(props.onUploadPhoto).not.toHaveBeenCalled();
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it('uploads the cropped photo and closes', async () => {
    const props = renderPhotoTab();
    await choose(jpeg());

    await userEvent.click(await screen.findByRole('button', { name: 'Utiliser cette photo' }));

    await waitFor(() => expect(props.onClose).toHaveBeenCalled());
    expect(props.onUploadPhoto).toHaveBeenCalledWith(expect.any(Blob));
    expect(vi.mocked(renderAvatarPhoto).mock.calls[0]![1].width).toBeGreaterThan(0);
  });

  it('keeps the crop open with a message when the upload fails, and lets the user retry', async () => {
    const onUploadPhoto = vi
      .fn()
      .mockRejectedValueOnce(new ApiError('down', { code: 503 }))
      .mockResolvedValueOnce(undefined);
    const props = renderPhotoTab({ onUploadPhoto });
    await choose(jpeg());

    await userEvent.click(await screen.findByRole('button', { name: 'Utiliser cette photo' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'La photo n’a pas pu être enregistrée. Vérifiez votre connexion, puis réessayez.'
    );
    expect(props.onClose).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Utiliser cette photo' }));

    await waitFor(() => expect(props.onClose).toHaveBeenCalled());
  });

  it('says why the server refused the photo', async () => {
    renderPhotoTab({
      onUploadPhoto: vi.fn().mockRejectedValue(
        new ApiError('Cette image ne peut pas servir de photo de profil.', {
          code: 400,
          reason: 'avatar_photo_invalid',
        })
      ),
    });
    await choose(jpeg());

    await userEvent.click(await screen.findByRole('button', { name: 'Utiliser cette photo' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Cette image ne peut pas servir de photo de profil.'
    );
  });

  it('crops the last photo chosen when an earlier one is still being read', async () => {
    let finishFirst: (photo: Awaited<ReturnType<typeof loadAvatarPhoto>>) => void = () => {};
    vi.mocked(loadAvatarPhoto)
      .mockImplementationOnce(() => new Promise((resolve) => (finishFirst = resolve)))
      .mockImplementationOnce(async () => ({
        image: document.createElement('img'),
        url: 'blob:second',
        width: 800,
        height: 600,
      }));
    renderPhotoTab();

    await choose(jpeg('first.jpg'));
    fireEvent.change(screen.getByTestId('avatar-photo-input'), {
      target: { files: [jpeg('second.jpg')] },
    });
    const image = await screen.findByTestId('avatar-photo-crop-image');
    await act(async () =>
      finishFirst({
        image: document.createElement('img'),
        url: 'blob:first',
        width: 800,
        height: 600,
      })
    );

    expect(image).toHaveAttribute('src', 'blob:second');
  });

  it('asks to wait after too many uploads', async () => {
    renderPhotoTab({
      onUploadPhoto: vi.fn().mockRejectedValue(new ApiError('slow down', { code: 429 })),
    });
    await choose(jpeg());

    await userEvent.click(await screen.findByRole('button', { name: 'Utiliser cette photo' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Vous avez changé de photo plusieurs fois de suite. Réessayez dans quelques minutes.'
    );
  });

  describe('when the crop frame changes size', () => {
    let frameWidth = 320;
    let notifyResize: () => void = () => {};

    beforeEach(() => {
      frameWidth = 320;
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: HTMLElement
      ) {
        const side = this.closest('[role="toolbar"]') ? frameWidth : 0;
        return { width: side, height: side, top: 0, left: 0, right: side, bottom: side } as DOMRect;
      });
      vi.stubGlobal(
        'ResizeObserver',
        class {
          constructor(callback: () => void) {
            notifyResize = callback;
          }
          observe() {}
          disconnect() {}
        }
      );
    });

    afterEach(() => {
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    });

    it('scales the photo with the frame, so the circle keeps the same part of it', async () => {
      renderPhotoTab();
      await choose(jpeg());
      const image = await screen.findByTestId('avatar-photo-crop-image');
      expect(image.style.height).toBe('320px');

      frameWidth = 160;
      act(() => notifyResize());

      expect(image.style.height).toBe('160px');
    });
  });

  it('puts the keyboard on the crop area once a photo is chosen', async () => {
    renderPhotoTab();
    await choose(jpeg());

    const area = await screen.findByRole('toolbar', {
      name: 'Position de la photo dans le cercle',
    });
    expect(area).toHaveFocus();
  });

  it('moves the photo with the arrow keys', async () => {
    renderPhotoTab();
    await choose(jpeg());
    const area = await screen.findByRole('toolbar', {
      name: 'Position de la photo dans le cercle',
    });
    const image = within(area).getByTestId('avatar-photo-crop-image');
    const before = image.style.transform;

    fireEvent.keyDown(area, { key: 'ArrowLeft' });

    expect(image.style.transform).not.toBe(before);
  });

  it('follows a drag even when the browser refuses to capture the pointer', async () => {
    Object.defineProperty(HTMLElement.prototype, 'setPointerCapture', {
      configurable: true,
      value: () => {
        throw new DOMException('The object can not be found here.', 'NotFoundError');
      },
    });
    renderPhotoTab();
    await choose(jpeg());
    const area = await screen.findByRole('toolbar', {
      name: 'Position de la photo dans le cercle',
    });
    const image = within(area).getByTestId('avatar-photo-crop-image');
    const before = image.style.transform;

    fireEvent.pointerDown(area, { pointerId: 3, buttons: 1, clientX: 160, clientY: 160 });
    fireEvent.pointerMove(area, { pointerId: 3, buttons: 1, clientX: 100, clientY: 160 });

    expect(image.style.transform).not.toBe(before);
    Reflect.deleteProperty(HTMLElement.prototype, 'setPointerCapture');
  });

  it('stops following the pointer once the button is released outside the frame', async () => {
    Reflect.deleteProperty(HTMLElement.prototype, 'setPointerCapture');
    renderPhotoTab();
    await choose(jpeg());
    const area = await screen.findByRole('toolbar', {
      name: 'Position de la photo dans le cercle',
    });
    const image = within(area).getByTestId('avatar-photo-crop-image');
    fireEvent.pointerDown(area, {
      pointerId: 4,
      pointerType: 'mouse',
      buttons: 1,
      clientX: 160,
      clientY: 160,
    });
    fireEvent.pointerMove(area, {
      pointerId: 4,
      pointerType: 'mouse',
      buttons: 1,
      clientX: 140,
      clientY: 160,
    });
    const afterDrag = image.style.transform;

    fireEvent.pointerMove(area, {
      pointerId: 4,
      pointerType: 'mouse',
      buttons: 0,
      clientX: 60,
      clientY: 160,
    });

    expect(image.style.transform).toBe(afterDrag);
  });

  it('shows the active photo as selected, with who can see it', () => {
    renderPicker({ currentAvatarId: PHOTO_ID, photoAvatarId: PHOTO_ID, generatedAvatarId: 'bolt' });

    expect(screen.getByRole('radio', { name: 'Utiliser ma photo' })).toHaveAttribute(
      'aria-checked',
      'true'
    );
    expect(screen.getByText('Visible sur votre profil et dans vos soirées.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remplacer' })).toBeInTheDocument();
  });

  it('keeps a photo set aside while a robot is the avatar, and selecting it brings it back', async () => {
    const props = renderPicker({
      currentAvatarId: 'bolt',
      photoAvatarId: PHOTO_ID,
      generatedAvatarId: 'bolt',
    });
    await userEvent.click(screen.getByRole('tab', { name: 'Ma photo' }));

    const tile = screen.getByRole('radio', { name: 'Utiliser ma photo' });
    expect(tile).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByText('Sélectionnez-la pour l’utiliser comme avatar.')).toBeInTheDocument();

    await userEvent.click(tile);

    expect(props.onSelect).toHaveBeenCalledWith(PHOTO_ID);
    await waitFor(() => expect(props.onClose).toHaveBeenCalled());
  });

  it('stays open and says why when the chosen avatar could not be saved', async () => {
    const props = renderPicker({
      currentAvatarId: 'bolt',
      photoAvatarId: PHOTO_ID,
      generatedAvatarId: 'bolt',
      onSelect: vi.fn().mockRejectedValue(
        new ApiError('Cette photo n’existe plus. Ajoutez-en une nouvelle.', {
          code: 404,
          reason: 'avatar_photo_not_found',
        })
      ),
    });
    await userEvent.click(screen.getByRole('tab', { name: 'Ma photo' }));

    await userEvent.click(screen.getByRole('radio', { name: 'Utiliser ma photo' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Cette photo n’existe plus. Ajoutez-en une nouvelle.'
    );
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it('replacing the photo goes through the crop step again', async () => {
    renderPicker({ currentAvatarId: PHOTO_ID, photoAvatarId: PHOTO_ID, generatedAvatarId: 'bolt' });

    await choose(jpeg());

    expect(await screen.findByRole('heading', { name: 'Recadrer la photo' })).toBeInTheDocument();
  });

  it.each([
    [PHOTO_ID, 'bolt', 'Votre avatar précédent reprend sa place.'],
    [PHOTO_ID, '', 'Vos initiales reprennent leur place.'],
    ['bolt', 'bolt', 'Elle disparaît de vos avatars.'],
  ])(
    'confirms before deleting (current %s, generated %s)',
    async (currentAvatarId, generatedAvatarId, message) => {
      const props = renderPicker({ currentAvatarId, photoAvatarId: PHOTO_ID, generatedAvatarId });
      await userEvent.click(screen.getByRole('tab', { name: 'Ma photo' }));

      await userEvent.click(screen.getByRole('button', { name: 'Supprimer' }));
      const dialog = await screen.findByTestId('avatar-photo-delete');
      expect(within(dialog).getByText('Supprimer votre photo ?')).toBeInTheDocument();
      expect(within(dialog).getByText(message)).toBeInTheDocument();

      await userEvent.click(within(dialog).getByRole('button', { name: 'Supprimer la photo' }));

      await waitFor(() => expect(props.onDeletePhoto).toHaveBeenCalled());
    }
  );

  it('says so when the deletion fails', async () => {
    renderPicker({
      currentAvatarId: PHOTO_ID,
      photoAvatarId: PHOTO_ID,
      generatedAvatarId: 'bolt',
      onDeletePhoto: vi.fn().mockRejectedValue(new ApiError('down', { code: 503 })),
    });

    await userEvent.click(screen.getByRole('button', { name: 'Supprimer' }));
    const dialog = await screen.findByTestId('avatar-photo-delete');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Supprimer la photo' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'La photo n’a pas pu être supprimée. Vérifiez votre connexion, puis réessayez.'
    );
  });
});

describe('AvatarPickerModal, characters', () => {
  const portrait = (name: string) => screen.getByRole('radio', { name });

  it.each([
    ['there is no avatar yet', ''],
    ['a character is the avatar', 'sheriff'],
    ['a robot chosen before is the avatar', 'bolt'],
  ])('opens on the characters when %s', (_case, currentAvatarId) => {
    renderPicker({ currentAvatarId });

    expect(screen.getByRole('tab', { name: 'Personnages' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
  });

  it('shows the twelve universes in order, eight portraits each', () => {
    renderPicker();

    const universes = screen.getAllByRole('heading', { level: 3 });
    expect(universes.map((heading) => heading.textContent)).toEqual([
      'Western',
      'Science-fiction',
      'Épouvante',
      'Film noir',
      'Fantasy',
      'Aventure',
      'Super-héros',
      'Péplum',
      'Comédie musicale',
      'Arts martiaux',
      'Années 80',
      'Animaux',
    ]);
    expect(screen.getAllByRole('radio')).toHaveLength(96);
  });

  it('names each portrait with its universe and draws it from the site', () => {
    renderPicker();

    const radio = portrait('La femme fatale, Film noir');
    expect(radio.querySelector('img')).toHaveAttribute(
      'src',
      '/avatars/characters/femme-fatale.svg'
    );
  });

  it('checks the current character', () => {
    renderPicker({ currentAvatarId: 'witch' });

    expect(portrait('La sorcière, Épouvante')).toHaveAttribute('aria-checked', 'true');
  });

  it('checks no portrait while a robot chosen before is the avatar', () => {
    renderPicker({ currentAvatarId: 'bolt' });

    expect(
      screen.getAllByRole('radio').filter((radio) => radio.getAttribute('aria-checked') === 'true')
    ).toEqual([]);
  });

  it('saves the clicked portrait and closes', async () => {
    const user = userEvent.setup();
    const props = renderPicker();

    await user.click(portrait('Le pingouin, Animaux'));

    expect(props.onSelect).toHaveBeenCalledExactlyOnceWith('penguin');
    await waitFor(() => expect(props.onClose).toHaveBeenCalled());
  });

  it('moves the selection with the arrows, from one universe to the next, without saving', async () => {
    const user = userEvent.setup();
    const props = renderPicker({ currentAvatarId: 'rider' });

    portrait('La cavalière, Western').focus();
    await user.keyboard('{ArrowRight}');

    expect(portrait('L’astronaute, Science-fiction')).toHaveFocus();
    expect(portrait('L’astronaute, Science-fiction')).toHaveAttribute('aria-checked', 'true');
    expect(props.onSelect).not.toHaveBeenCalled();
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it('saves the portrait reached with the arrows once it is activated', async () => {
    const user = userEvent.setup();
    const props = renderPicker({ currentAvatarId: 'sheriff' });

    portrait('Le shérif, Western').focus();
    await user.keyboard('{ArrowRight}{ArrowRight}{Enter}');

    expect(props.onSelect).toHaveBeenCalledExactlyOnceWith('pioneer');
  });

  it('drops the browsed portrait when the dialog is closed without saving', async () => {
    const user = userEvent.setup();
    const props = renderPicker({ currentAvatarId: 'sheriff' });

    portrait('Le shérif, Western').focus();
    await user.keyboard('{ArrowRight}');
    await user.click(screen.getByRole('button', { name: 'Fermer' }));

    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(props.onSelect).not.toHaveBeenCalled();
    expect(portrait('Le shérif, Western')).toHaveAttribute('aria-checked', 'true');
  });

  it('scrolls to a universe from its shortcut', async () => {
    const user = userEvent.setup();
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    renderPicker();

    await user.click(screen.getByRole('button', { name: 'Animaux' }));

    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView.mock.contexts[0]).toBe(
      screen.getByRole('heading', { level: 3, name: 'Animaux' }).closest('section')
    );
  });

  it('marks the shortcut of the universe it goes to', async () => {
    const user = userEvent.setup();
    Element.prototype.scrollIntoView = vi.fn();
    renderPicker();
    const shortcut = (name: string) => screen.getByRole('button', { name });

    expect(shortcut('Western')).toHaveAttribute('aria-pressed', 'true');

    await user.click(shortcut('Années 80'));

    expect(shortcut('Années 80')).toHaveAttribute('aria-pressed', 'true');
    expect(shortcut('Western')).toHaveAttribute('aria-pressed', 'false');
  });

  it('opens on the universe of the current portrait', async () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    renderPicker({ currentAvatarId: 'penguin' });

    await waitFor(() =>
      expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' })
    );
    expect(scrollIntoView.mock.contexts[0]).toBe(
      screen.getByRole('heading', { level: 3, name: 'Animaux' }).closest('section')
    );
    expect(screen.getByRole('button', { name: 'Animaux' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('opens at the top when the avatar is not a portrait', async () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    renderPicker({ currentAvatarId: 'bolt' });
    await new Promise(requestAnimationFrame);

    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Western' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('stays open with a generic message when a portrait could not be saved', async () => {
    const props = renderPicker({
      onSelect: vi.fn().mockRejectedValue(new ApiError('down', { code: 503 })),
    });

    await userEvent.click(portrait('Le shérif, Western'));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'L’avatar n’a pas pu être enregistré. Vérifiez votre connexion, puis réessayez.'
    );
    expect(props.onClose).not.toHaveBeenCalled();
  });
});
