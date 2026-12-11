import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { apiErrorJson, apiJson } from '@/mocks/apiJson';
import { TEST_API_V1 } from '@/mocks/handlers';
import { buildUserProfile } from '@/test-utils/userProfile';
import { AppTestProviders, createTestQueryClient } from '@/test-utils/queryWrapper';
import { queryKeys } from '@/shared/hooks/queryKeys';
import type { ApiSchemas } from '@/shared/api/contract';
import AvatarFramePanel from '@/features/auth/components/AvatarFramePanel';

type FrameItem = ApiSchemas['AvatarFrameItem'];

const FRAMES: FrameItem[] = [
  { id: 'flame', unlocked: true, current: 4, target: 3 },
  { id: 'patron', unlocked: false, current: 0, target: 1 },
  { id: 'filmBronze', unlocked: true, current: 12, target: 5 },
  { id: 'filmSilver', unlocked: false, current: 12, target: 15 },
  { id: 'filmGold', unlocked: false, current: 12, target: 30 },
  { id: 'clap', unlocked: false, current: 1, target: 5 },
  { id: 'wheel', unlocked: false, current: 2, target: 3 },
  { id: 'critic', unlocked: false, current: 7, target: 20 },
  { id: 'popcorn', unlocked: false, current: 3200, target: 5000 },
];

let me = buildUserProfile();

const meHandler = http.get(`${TEST_API_V1}/auth/me`, () => apiJson<'UserProfileResponse'>(me));

const framesHandler = (selected: ApiSchemas['AvatarFrame'] | null = null) =>
  http.get(`${TEST_API_V1}/users/me/avatar-frames`, () =>
    apiJson<'AvatarFramesResponse'>({ selected, frames: FRAMES })
  );

function renderPanel(currentFrame: ApiSchemas['AvatarFrame'] | null = null) {
  me = buildUserProfile({ avatarFrame: currentFrame });
  const client = createTestQueryClient();
  client.setQueryData(queryKeys.auth.me, me);
  render(
    <AppTestProviders client={client}>
      <AvatarFramePanel avatarId="bolt" pseudo="Léa" currentFrame={currentFrame} />
    </AppTestProviders>
  );
  return client;
}

describe('AvatarFramePanel', () => {
  const server = setupServer(meHandler);

  beforeAll(() => server.listen({ onUnhandledFrame: 'warn' }));
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());

  it('lists no frame first, then every frame, the locked ones disabled with their progress', async () => {
    server.use(framesHandler());
    renderPanel();

    const group = await screen.findByRole('radiogroup', { name: 'Cadre' });
    const options = within(group).getAllByRole('radio');
    expect(options).toHaveLength(10);
    expect(options[0]).toHaveAccessibleName('Aucun');
    expect(options[0]).toHaveAttribute('aria-checked', 'true');
    expect(within(group).getByRole('radio', { name: /^Flamme/ })).toBeEnabled();
    const silver = within(group).getByRole('radio', { name: /^Pellicule argent/ });
    expect(silver).toBeDisabled();
    expect(silver).toHaveTextContent('12 / 15');
    expect(within(group).getByRole('radio', { name: /^Pop-corn/ })).toHaveTextContent(
      '3 200 / 5 000'
    );
  });

  it('offers to support on Ko-fi while the Patron frame is locked', async () => {
    server.use(framesHandler());
    renderPanel();

    expect(await screen.findByRole('link', { name: /Soutenir sur Ko-fi/ })).toHaveAttribute(
      'href',
      expect.stringContaining('ko-fi.com')
    );
  });

  it('saves an unlocked frame and shows it in the preview', async () => {
    let saved: unknown = null;
    server.use(
      framesHandler(),
      http.put(`${TEST_API_V1}/users/me/avatar-frame`, async ({ request }) => {
        saved = await request.json();
        me = buildUserProfile({ avatarFrame: 'flame' });
        return apiJson<'UserProfileResponse'>(me);
      })
    );
    const user = userEvent.setup();
    const client = renderPanel();

    await user.click(await screen.findByRole('radio', { name: /^Flamme/ }));

    await waitFor(() => expect(saved).toEqual({ frame: 'flame' }));
    await waitFor(() =>
      expect(
        client.getQueryData<ApiSchemas['UserProfileResponse']>(queryKeys.auth.me)?.avatarFrame
      ).toBe('flame')
    );
    expect(
      screen.getByTestId('avatar-frame-preview').querySelector('[data-frame]')
    ).toHaveAttribute('data-frame', 'flame');
  });

  it('removes the frame when choosing none', async () => {
    let removed = false;
    server.use(
      framesHandler('flame'),
      http.delete(`${TEST_API_V1}/users/me/avatar-frame`, () => {
        removed = true;
        me = buildUserProfile({ avatarFrame: null });
        return apiJson<'UserProfileResponse'>(me);
      })
    );
    const user = userEvent.setup();
    renderPanel('flame');

    await user.click(await screen.findByRole('radio', { name: 'Aucun' }));

    await waitFor(() => expect(removed).toBe(true));
  });

  it('says so when the frame could not be saved', async () => {
    server.use(
      framesHandler(),
      http.put(`${TEST_API_V1}/users/me/avatar-frame`, () =>
        apiErrorJson(400, 'avatar_frame_locked')
      )
    );
    const user = userEvent.setup();
    renderPanel();

    await user.click(await screen.findByRole('radio', { name: /^Flamme/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Ce cadre n’est pas encore débloqué.'
    );
  });

  it('sends nothing when the chosen frame is picked again', async () => {
    let calls = 0;
    server.use(
      framesHandler('flame'),
      http.put(`${TEST_API_V1}/users/me/avatar-frame`, () => {
        calls += 1;
        return apiJson<'UserProfileResponse'>(me);
      })
    );
    const user = userEvent.setup();
    renderPanel('flame');

    await user.click(await screen.findByRole('radio', { name: /^Flamme/ }));

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(calls).toBe(0);
  });

  it('ignores another choice while the first one is saving', async () => {
    const saved: unknown[] = [];
    let release: () => void = () => undefined;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      framesHandler(),
      http.put(`${TEST_API_V1}/users/me/avatar-frame`, async ({ request }) => {
        saved.push(await request.json());
        await pending;
        me = buildUserProfile({ avatarFrame: 'flame' });
        return apiJson<'UserProfileResponse'>(me);
      })
    );
    const user = userEvent.setup();
    renderPanel();

    await user.click(await screen.findByRole('radio', { name: /^Flamme/ }));
    await waitFor(() => expect(saved).toHaveLength(1));
    await user.click(screen.getByRole('radio', { name: /^Pellicule bronze/ }));
    release();

    await waitFor(() =>
      expect(
        screen.getByTestId('avatar-frame-preview').querySelector('[data-frame]')
      ).toHaveAttribute('data-frame', 'flame')
    );
    expect(saved).toEqual([{ frame: 'flame' }]);
  });

  it('leaves out a frame this version does not know yet', async () => {
    server.use(
      http.get(`${TEST_API_V1}/users/me/avatar-frames`, () =>
        apiJson<'AvatarFramesResponse'>({
          selected: null,
          frames: [
            ...FRAMES,
            { id: 'neon' as ApiSchemas['AvatarFrame'], unlocked: true, current: 1, target: 1 },
          ],
        })
      )
    );
    renderPanel();

    const group = await screen.findByRole('radiogroup', { name: 'Cadre' });
    expect(within(group).getAllByRole('radio')).toHaveLength(10);
  });

  it('shows the progress of a kept frame whose count has dropped', async () => {
    server.use(
      http.get(`${TEST_API_V1}/users/me/avatar-frames`, () =>
        apiJson<'AvatarFramesResponse'>({
          selected: 'critic',
          frames: FRAMES.map((item) => (item.id === 'critic' ? { ...item, unlocked: true } : item)),
        })
      )
    );
    renderPanel('critic');

    const critic = await screen.findByRole('radio', { name: /^Critique/ });
    expect(critic).toBeEnabled();
    expect(critic).toHaveTextContent('7 / 20');
  });

  it('says so when the frames could not be loaded', async () => {
    server.use(
      http.get(
        `${TEST_API_V1}/users/me/avatar-frames`,
        () => new HttpResponse(null, { status: 500 })
      )
    );
    renderPanel();

    expect(await screen.findByText('Les cadres n’ont pas pu être chargés.')).toBeInTheDocument();
  });
});
