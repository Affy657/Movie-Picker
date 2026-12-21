import { within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { nightCard, nightMovie, searchCard } from '@/test-utils/mcpCards';
import { PROTOCOL_VERSION, startCardApp } from './cardApp';
import type { NightCard, SearchCard } from './cardData';

type Sent = {
  jsonrpc: '2.0';
  id?: number | string;
  method?: string;
  params?: Record<string, unknown>;
  result?: unknown;
  error?: { code: number; message: string };
};

type Answer = (params: Record<string, unknown>) => unknown;

const toolResult = (card: NightCard | SearchCard) => {
  const { kind: _kind, ...payload } = card;
  return { content: [{ type: 'text', text: JSON.stringify(payload) }], structuredContent: payload };
};

const failedTool = { isError: true, content: [{ type: 'text', text: 'Event is finished.' }] };

function fakeHost(answers: Record<string, Answer> = {}, withResizeObserver = false) {
  const listeners: ((event: MessageEvent) => void)[] = [];
  const sent: Sent[] = [];
  const observed: Element[] = [];
  let resize: (() => void) | null = null;
  const deliver = (data: Sent) => {
    for (const listener of listeners) listener({ data } as MessageEvent);
  };
  const reply = (message: Sent) => {
    const answer = answers[message.method ?? ''];
    if (!answer) return;
    try {
      deliver({ jsonrpc: '2.0', id: message.id, result: answer(message.params ?? {}) });
    } catch (error) {
      deliver({ jsonrpc: '2.0', id: message.id, error: { code: -1, message: String(error) } });
    }
  };
  const parent = {
    postMessage: (message: Sent) => {
      sent.push(message);
      if (message.method && message.id !== undefined) queueMicrotask(() => reply(message));
    },
  };
  class FakeResizeObserver {
    constructor(callback: () => void) {
      resize = callback;
    }
    observe(target: Element) {
      observed.push(target);
    }
  }
  const win = {
    parent: parent as unknown as Window,
    addEventListener: (_type: string, listener: (event: MessageEvent) => void) => {
      listeners.push(listener);
    },
    document,
    ...(withResizeObserver
      ? { ResizeObserver: FakeResizeObserver as unknown as typeof ResizeObserver }
      : {}),
  };
  const root = document.createElement('main');
  document.body.append(root);
  const app = startCardApp(win as unknown as Window, root, 'data:logo', () => true);
  const notify = (method: string, params: unknown) =>
    deliver({ jsonrpc: '2.0', method, params } as Sent);
  const ask = (id: number, method: string) => deliver({ jsonrpc: '2.0', id, method });
  const calls = (method: string) => sent.filter((message) => message.method === method);
  const toolCalls = () => calls('tools/call').map((message) => message.params);
  return {
    app,
    root,
    ui: within(root),
    sent,
    observed,
    resize: () => resize?.(),
    notify,
    ask,
    calls,
    toolCalls,
  };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

async function startedWith(card: NightCard | SearchCard, answers: Record<string, Answer> = {}) {
  const host = fakeHost({
    'ui/initialize': () => ({ hostContext: { locale: 'fr-FR' } }),
    ...answers,
  });
  await host.app.ready;
  host.notify('ui/notifications/tool-result', toolResult(card));
  return host;
}

describe('the card app', () => {
  afterEach(() => {
    document.body.replaceChildren();
    document.head.querySelector('#host-fonts')?.remove();
    const html = document.documentElement;
    delete html.dataset.theme;
    html.removeAttribute('style');
    html.lang = '';
  });

  it('introduces itself to the host and takes on its theme, colours, fonts and language', async () => {
    const host = fakeHost(
      {
        'ui/initialize': () => ({
          hostContext: {
            theme: 'dark',
            locale: 'en-US',
            styles: {
              variables: { '--color-text-primary': 'white', '--color-border-primary': undefined },
              css: { fonts: '@font-face { font-family: Host; }' },
            },
          },
        }),
      },
      true
    );

    await host.app.ready;

    expect(host.calls('ui/initialize')[0]?.params).toEqual({
      appCapabilities: { availableDisplayModes: ['inline'] },
      appInfo: { name: 'movie-picker', version: '1.0.0' },
      protocolVersion: PROTOCOL_VERSION,
    });
    expect(host.calls('ui/notifications/initialized')).toHaveLength(1);
    const html = document.documentElement;
    expect(html.dataset.theme).toBe('dark');
    expect(html.style.getPropertyValue('--color-text-primary')).toBe('white');
    expect(html.lang).toBe('en');
    expect(document.getElementById('host-fonts')?.textContent).toBe(
      '@font-face { font-family: Host; }'
    );
    expect(host.observed).toEqual([document.body]);
    expect(host.root).toBeEmptyDOMElement();

    host.notify('ui/notifications/tool-result', toolResult(nightCard()));

    expect(host.ui.getByRole('heading', { name: 'Soirée chez Léa' })).toBeInTheDocument();
    expect(host.ui.getByRole('button', { name: 'Vote for Whiplash' })).toBeInTheDocument();
    const sizes = host.calls('ui/notifications/size-changed').length;
    host.resize();
    expect(host.calls('ui/notifications/size-changed')).toHaveLength(sizes + 1);
  });

  it('keeps the page as it is when the host gives no context', async () => {
    const host = fakeHost({ 'ui/initialize': () => undefined });

    await host.app.ready;

    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(document.documentElement.lang).toBe('fr');
    expect(host.calls('ui/notifications/initialized')).toHaveLength(1);
  });

  it('stays quiet when the host refuses to start it', async () => {
    const host = fakeHost({
      'ui/initialize': () => {
        throw new Error('refused');
      },
    });

    await expect(host.app.ready).resolves.toBeUndefined();
    expect(host.calls('ui/notifications/initialized')).toHaveLength(0);
  });

  it('follows the host when its context changes', async () => {
    const host = await startedWith(nightCard());

    host.notify('ui/notifications/host-context-changed', { theme: 'light', locale: 'en' });

    expect(document.documentElement.dataset.theme).toBe('light');
    expect(host.ui.getByRole('button', { name: 'Open' })).toBeInTheDocument();
  });

  it('ignores a result that is not a card', async () => {
    const host = await startedWith(nightCard());

    host.notify('ui/notifications/tool-result', { content: [{ type: 'text', text: 'Done.' }] });

    expect(host.ui.getByRole('heading', { name: 'Soirée chez Léa' })).toBeInTheDocument();
  });

  it('answers the requests of the host, and refuses those it does not know', async () => {
    const host = fakeHost();

    host.ask(7, 'ui/resource-teardown');
    host.ask(8, 'ping');
    host.ask(9, 'ui/unknown');

    expect(host.sent.filter((message) => message.id !== undefined && !message.method)).toEqual([
      { jsonrpc: '2.0', id: 7, result: {} },
      { jsonrpc: '2.0', id: 8, result: {} },
      { jsonrpc: '2.0', id: 9, error: { code: -32601, message: 'Method not found' } },
    ]);
  });

  it('opens the night through the host', async () => {
    const host = await startedWith(nightCard(), { 'ui/open-link': () => ({}) });

    host.ui.getByRole('button', { name: 'Ouvrir' }).click();

    expect(host.calls('ui/open-link')[0]?.params).toEqual({
      url: 'https://www.movie-picker.fr/e/soiree',
    });
  });

  describe('in a night', () => {
    const voted = nightCard({ movies: [nightMovie({ myVote: 1, votesUp: 1, score: 1 })] });

    it('votes for a movie, tells the model, then shows the night again', async () => {
      const host = await startedWith(nightCard(), {
        'tools/call': (params) =>
          params.name === 'get_movie_night' ? toolResult(voted) : { content: [] },
        'ui/update-model-context': () => ({}),
      });

      host.ui.getByRole('button', { name: 'Voter pour Whiplash' }).click();
      await vi.waitFor(() =>
        expect(host.ui.getByRole('button', { name: 'Voter pour Whiplash' })).toHaveAttribute(
          'aria-pressed',
          'true'
        )
      );

      expect(host.toolCalls()).toEqual([
        { name: 'vote_for_movie', arguments: { slug: 'soiree', movieId: 'm1', vote: 'up' } },
        { name: 'get_movie_night', arguments: { slug: 'soiree' } },
      ]);
      expect(host.calls('ui/update-model-context')[0]?.params).toEqual({
        content: [{ type: 'text', text: 'On the Movie Picker card, the user voted for Whiplash.' }],
      });
      expect(host.root.querySelector('.card')).toHaveAttribute('aria-busy', 'false');
    });

    it('votes against a movie', async () => {
      const host = await startedWith(nightCard(), { 'tools/call': () => toolResult(nightCard()) });

      host.ui.getByRole('button', { name: 'Voter contre Whiplash' }).click();
      await settle();

      expect(host.toolCalls()[0]).toEqual({
        name: 'vote_for_movie',
        arguments: { slug: 'soiree', movieId: 'm1', vote: 'down' },
      });
    });

    it('removes the vote when the same vote is tapped again', async () => {
      const host = await startedWith(voted, { 'tools/call': () => toolResult(nightCard()) });

      host.ui.getByRole('button', { name: 'Voter pour Whiplash' }).click();
      await settle();

      expect(host.toolCalls()[0]).toEqual({
        name: 'clear_my_vote',
        arguments: { slug: 'soiree', movieId: 'm1' },
      });
    });

    it('marks a movie as seen, and unmarks it on a second tap', async () => {
      const seen = nightCard({ movies: [nightMovie({ seenByMe: true, seenBy: ['Adrien'] })] });
      const host = await startedWith(nightCard(), {
        'tools/call': (params) =>
          params.name === 'get_movie_night' ? toolResult(seen) : { content: [] },
      });

      host.ui.getByRole('button', { name: 'J’ai déjà vu Whiplash' }).click();
      await vi.waitFor(() =>
        expect(host.ui.getByRole('button', { name: 'J’ai déjà vu Whiplash' })).toHaveAttribute(
          'aria-pressed',
          'true'
        )
      );
      host.ui.getByRole('button', { name: 'J’ai déjà vu Whiplash' }).click();
      await settle();

      expect(host.toolCalls().map((call) => call?.name)).toEqual([
        'mark_movie_seen',
        'get_movie_night',
        'unmark_movie_seen',
        'get_movie_night',
      ]);
    });

    it('does not send a second action while the first one runs', async () => {
      const host = await startedWith(nightCard(), { 'tools/call': () => toolResult(nightCard()) });

      host.ui.getByRole('button', { name: 'Voter pour Whiplash' }).click();
      expect(host.root.querySelector('.card')).toHaveAttribute('aria-busy', 'true');
      const stale = host.ui.getByRole('button', { name: 'Voter contre Whiplash' });
      stale.removeAttribute('disabled');
      stale.click();
      await settle();

      expect(host.toolCalls().map((call) => call?.name)).toEqual([
        'vote_for_movie',
        'get_movie_night',
      ]);
    });

    it('says when the action failed', async () => {
      const host = await startedWith(nightCard(), { 'tools/call': () => failedTool });

      host.ui.getByRole('button', { name: 'Voter pour Whiplash' }).click();

      expect(await host.ui.findByRole('alert')).toHaveTextContent(
        'L’action n’a pas abouti. Réessayez ou ouvrez la soirée.'
      );
      expect(host.toolCalls()).toHaveLength(1);
      expect(host.calls('ui/update-model-context')).toHaveLength(0);
    });
  });

  describe('after a finished night', () => {
    const dune = (rating: number | null) =>
      nightMovie({ movieId: 'dune', title: 'Dune', winner: true, myRatingOutOf10: rating });
    const finished = (rating: number | null) =>
      nightCard({ status: 'finished', movies: [dune(rating)] });

    it('starts from the rating already given, and saves the one picked', async () => {
      const host = await startedWith(finished(6), {
        'tools/call': (params) =>
          params.name === 'get_movie_night' ? toolResult(finished(9)) : { content: [] },
        'ui/update-model-context': () => ({}),
      });
      expect(
        host.ui.getByText('Votre note\u00a0: 3 sur 5', { normalizer: (text) => text })
      ).toBeInTheDocument();

      host.ui.getByRole('button', { name: '5 sur 5' }).click();
      host.ui.getByRole('button', { name: '5 sur 5' }).click();
      host.ui.getByRole('button', { name: 'Enregistrer ma note' }).click();
      await vi.waitFor(() => expect(host.ui.getByText('Note enregistrée')).toBeInTheDocument());

      expect(host.toolCalls()[0]).toEqual({
        name: 'rate_movie',
        arguments: { slug: 'soiree', movieId: 'dune', stars: 4.5 },
      });
      expect(host.calls('ui/update-model-context')[0]?.params).toEqual({
        content: [
          { type: 'text', text: 'On the Movie Picker card, the user rated Dune 4.5 out of 5.' },
        ],
      });
      expect(host.ui.getByRole('button', { name: 'Enregistrer ma note' })).toBeDisabled();
      expect(host.ui.getByRole('button', { name: '5 sur 5' })).toHaveClass('half');
    });

    it('waits for a star when the movie has no rating yet', async () => {
      const host = await startedWith(finished(null));

      expect(host.ui.getByRole('button', { name: 'Enregistrer ma note' })).toBeDisabled();
    });
  });

  describe('in search results', () => {
    it('keeps the words searched for its title', async () => {
      const host = fakeHost({ 'ui/initialize': () => ({}) });
      await host.app.ready;

      host.notify('ui/notifications/tool-input', { arguments: { query: 'casse' } });
      host.notify('ui/notifications/tool-result', toolResult(searchCard()));

      expect(host.ui.getByRole('heading', { level: 2 })).toHaveTextContent('casse');
    });

    it('forgets a query that is not text', async () => {
      const host = fakeHost({ 'ui/initialize': () => ({}) });
      await host.app.ready;

      host.notify('ui/notifications/tool-input', { arguments: { query: 3 } });
      host.notify('ui/notifications/tool-result', toolResult(searchCard()));

      expect(host.ui.queryByText(/«/)).toBeNull();
    });

    it('proposes a movie in the night and marks it proposed', async () => {
      const host = await startedWith(searchCard(), {
        'tools/call': () => ({ content: [] }),
        'ui/update-model-context': () => ({}),
      });

      host.ui.getByRole('button', { name: 'Proposer Heat' }).click();
      await vi.waitFor(() =>
        expect(host.ui.getByRole('button', { name: 'Proposé' })).toBeDisabled()
      );

      expect(host.toolCalls()).toEqual([
        { name: 'propose_movie', arguments: { slug: 'soiree', tmdbId: 949, mediaType: 'movie' } },
      ]);
      expect(host.calls('ui/update-model-context')[0]?.params).toEqual({
        content: [
          {
            type: 'text',
            text: 'On the Movie Picker card, the user proposed Heat in Soirée chez Léa.',
          },
        ],
      });
    });
  });
});
