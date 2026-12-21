import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { onlineManager } from '@tanstack/react-query';
import { delay, http, HttpResponse } from 'msw';
import { apiErrorJson, apiJson, type ApiSchemas } from '@/mocks/apiJson';
import { TEST_API_BASE, TEST_API_V1 } from '@/mocks/handlers';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { APP_VERSION } from '@/shared/appVersion';
import { ROUTES } from '@/app/routes';
import ServiceStatusPage from '@/app/pages/ServiceStatusPage';
import { server, setBaseHandlers } from '@/mocks/server';

const READY_URL = `${TEST_API_BASE}/health/ready`;

const READY: ApiSchemas['HealthReadyResponse'] = {
  status: 'ready',
  service: 'movie-picker-api',
  release: 'a58726d3f1c2',
  dependencies: [{ name: 'mongodb', status: 'ok', durationMs: 12 }],
};

const DATABASE_DOWN: ApiSchemas['HealthReadyResponse'] = {
  ...READY,
  status: 'unavailable',
  dependencies: [{ name: 'mongodb', status: 'unavailable', durationMs: 2000 }],
};

const answersReady = () => http.get(READY_URL, () => apiJson<'HealthReadyResponse'>(READY));
const answersDatabaseDown = () =>
  http.get(READY_URL, () => apiJson<'HealthReadyResponse'>(DATABASE_DOWN, { status: 503 }));
const doesNotAnswer = () => http.get(READY_URL, () => HttpResponse.error());

const HISTORY_URL = `${TEST_API_V1}/status/history`;

type HistoryDay = ApiSchemas['ServiceStatusDayResponse'];

const UNMEASURED = { measuredMinutes: 0, downMinutes: 0 };
const FULL_DAY = { measuredMinutes: 1440, downMinutes: 0 };

function historyDays(count: number, overrides: Record<number, Partial<HistoryDay>> = {}) {
  return Array.from({ length: count }, (_, index): HistoryDay => {
    const date = new Date(Date.UTC(2026, 8, 19 + index)).toISOString().slice(0, 10);
    return {
      date,
      site: UNMEASURED,
      api: UNMEASURED,
      database: UNMEASURED,
      medianLatencyMs: null,
      versions: [],
      ...overrides[index],
    };
  });
}

const EMPTY_HISTORY: ApiSchemas['ServiceStatusHistoryResponse'] = {
  days: historyDays(90),
  incidents: [],
};

const answersHistory = (history: ApiSchemas['ServiceStatusHistoryResponse']) =>
  http.get(HISTORY_URL, () => apiJson<'ServiceStatusHistoryResponse'>(history));

const OBJECTIVES_URL = `${TEST_API_V1}/status/objectives`;

type Objective = ApiSchemas['ServiceObjectiveResponse'];

const answersObjectives = (objectives: Objective[]) =>
  http.get(OBJECTIVES_URL, () =>
    apiJson<'ServiceObjectivesResponse'>({ windowDays: 28, objectives })
  );

function budgetByDay(measuredDays: number, remaining: number): (number | null)[] {
  return Array.from({ length: 28 }, (_, index) => (index < 28 - measuredDays ? null : remaining));
}

const AVAILABILITY: Objective = {
  kind: 'availability',
  goal: 0.995,
  thresholdMs: null,
  measured: 0.99971,
  budgetRemaining: 0.942,
  budgetRemainingByDay: budgetByDay(28, 0.942),
};

const LATENCY: Objective = {
  kind: 'latency',
  goal: 0.95,
  thresholdMs: 500,
  measured: 0.979,
  budgetRemaining: 0.58,
  budgetRemainingByDay: budgetByDay(28, 0.58),
};

setBaseHandlers(answersHistory(EMPTY_HISTORY), answersObjectives([]));

afterEach(() => {
  onlineManager.setOnline(true);
  localStorage.removeItem('moviepicker-locale');
  vi.useRealTimers();
});

function renderPage() {
  return render(
    <AppTestProviders>
      <MemoryRouter initialEntries={[ROUTES.serviceStatus]}>
        <ServiceStatusPage />
      </MemoryRouter>
    </AppTestProviders>
  );
}

function stateOf(component: string) {
  const services = screen.getByRole('list', { name: 'Services vérifiés' });
  const row = within(services).getByText(component).closest('li') as HTMLElement;
  return row.textContent ?? '';
}

describe('ServiceStatusPage', () => {
  it('says everything works when the API and the database answer', async () => {
    server.use(answersReady());

    renderPage();

    expect(screen.getByRole('heading', { name: 'État du service', level: 1 })).toBeInTheDocument();
    expect(await screen.findByText('Tout fonctionne')).toBeInTheDocument();
    expect(stateOf('Site')).toContain('Opérationnel');
    expect(stateOf('API')).toContain('Opérationnelle');
    expect(stateOf('Base de données')).toContain('Opérationnelle');
  });

  it('shows the app version and the build the API serves', async () => {
    server.use(answersReady());

    renderPage();

    expect(await screen.findByText('API a58726d')).toBeInTheDocument();
    expect(screen.getByText(`Version ${APP_VERSION}`)).toBeInTheDocument();
    expect(screen.getByText('Vérifié à l’instant')).toBeInTheDocument();
  });

  it('says the service is disrupted when the database does not answer', async () => {
    server.use(answersDatabaseDown());

    renderPage();

    expect(await screen.findByText('Service perturbé')).toBeInTheDocument();
    expect(stateOf('API')).toContain('Opérationnelle');
    expect(stateOf('Base de données')).toContain('Indisponible');
  });

  it('says the service is unavailable when the API does not answer', async () => {
    server.use(doesNotAnswer());

    renderPage();

    expect(await screen.findByText('Service indisponible')).toBeInTheDocument();
    expect(stateOf('Site')).toContain('Opérationnel');
    expect(stateOf('API')).toContain('Indisponible');
    expect(stateOf('Base de données')).toContain('Impossible à vérifier');
  });

  it('keeps the site operational while the first check runs', async () => {
    server.use(
      http.get(READY_URL, async () => {
        await delay('infinite');
        return apiJson<'HealthReadyResponse'>(READY);
      })
    );

    renderPage();

    expect(await screen.findByText('Vérification en cours…')).toBeInTheDocument();
    expect(stateOf('Site')).toContain('Opérationnel');
    expect(stateOf('API')).toContain('Vérification…');
  });

  it('marks nothing as down and cannot check while the visitor is offline', async () => {
    onlineManager.setOnline(false);
    server.use(answersReady());

    renderPage();

    expect(await screen.findByText('Vous êtes hors ligne')).toBeInTheDocument();
    expect(stateOf('API')).toContain('Impossible à vérifier');
    expect(screen.getByRole('button', { name: 'Vérifier maintenant' })).toBeDisabled();
  });

  it('checks again on demand', async () => {
    server.use(answersReady());
    renderPage();
    await screen.findByText('Tout fonctionne');

    server.use(doesNotAnswer());
    await userEvent.click(screen.getByRole('button', { name: 'Vérifier maintenant' }));

    expect(await screen.findByText('Service indisponible')).toBeInTheDocument();
  });

  it('keeps the last known state when the checks are rate limited', async () => {
    let calls = 0;
    server.use(
      http.get(READY_URL, () => {
        calls += 1;
        return calls === 1
          ? apiJson<'HealthReadyResponse'>(READY)
          : apiErrorJson(429, 'rate_limited');
      })
    );
    renderPage();
    await screen.findByText('Tout fonctionne');

    await userEvent.click(screen.getByRole('button', { name: 'Vérifier maintenant' }));

    await vi.waitFor(() => expect(calls).toBe(2));
    expect(screen.getByText('Tout fonctionne')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Vérifier maintenant' })).toBeEnabled();
  });

  it('checks again every 30 seconds', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    server.use(answersReady());
    renderPage();
    await screen.findByText('Tout fonctionne');

    server.use(answersDatabaseDown());
    await act(() => vi.advanceTimersByTimeAsync(30_000));

    expect(await screen.findByText('Service perturbé')).toBeInTheDocument();
  });

  it('tells how long ago the last check ran', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    server.use(answersReady());
    renderPage();
    await screen.findByText('Vérifié à l’instant');

    await act(() => vi.advanceTimersByTimeAsync(12_000));

    expect(screen.getByText('Vérifié il y a 12 secondes')).toBeInTheDocument();
  });

  it('speaks English when the visitor chose it', async () => {
    localStorage.setItem('moviepicker-locale', 'en');
    server.use(answersReady());

    renderPage();

    expect(await screen.findByText('All systems working')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Service status', level: 1 })).toBeInTheDocument();
  });
  describe('history', () => {
    const measuredDay = { site: FULL_DAY, api: FULL_DAY, database: FULL_DAY };

    it('shows the share of time each service answered over the days measured so far', async () => {
      server.use(
        answersReady(),
        answersHistory({
          days: historyDays(90, {
            88: { ...measuredDay, medianLatencyMs: 140, versions: ['1.75.0'] },
            89: {
              ...measuredDay,
              api: { measuredMinutes: 1440, downMinutes: 25 },
              medianLatencyMs: 162,
              versions: ['1.75.0', '1.76.0'],
            },
          }),
          incidents: [
            {
              component: 'api',
              startedAt: '2026-12-17T02:10:00Z',
              endedAt: '2026-12-17T02:35:00Z',
              durationMinutes: 25,
              version: '1.75.0',
            },
          ],
        })
      );

      renderPage();

      expect(await screen.findByText('99,13 % sur 2 jours')).toBeInTheDocument();
      expect(screen.getAllByText('100 % sur 2 jours')).toHaveLength(2);
      expect(screen.getByText('162 ms')).toBeInTheDocument();
      const incidents = screen.getByRole('region', { name: 'Incidents' });
      expect(within(incidents).getByText('API indisponible')).toBeInTheDocument();
      expect(
        within(incidents).getByText('De 03:10 à 03:35, 25 min, version 1.75.0')
      ).toBeInTheDocument();
    });

    it('describes a day as the visitor moves along the bars', async () => {
      server.use(
        answersReady(),
        answersHistory({
          days: historyDays(90, {
            88: {
              ...measuredDay,
              api: { measuredMinutes: 1440, downMinutes: 25 },
              versions: ['1.75.0'],
            },
            89: measuredDay,
          }),
          incidents: [
            {
              component: 'api',
              startedAt: '2026-12-16T02:10:00Z',
              endedAt: '2026-12-16T02:35:00Z',
              durationMinutes: 25,
              version: '1.75.0',
            },
          ],
        })
      );
      renderPage();
      const apiDays = await screen.findByRole('slider', {
        name: 'Disponibilité de l’API, jour par jour',
      });

      act(() => apiDays.focus());
      fireEvent.change(apiDays, { target: { value: '88' } });

      expect(apiDays).toHaveAttribute(
        'aria-valuetext',
        'Mercredi 16 décembre, Indisponible 25 min, API indisponible de 03:10 à 03:35, Version 1.75.0'
      );
    });

    it('starts empty until the first check is recorded', async () => {
      server.use(answersReady());

      renderPage();

      expect(await screen.findAllByText('Pas encore de relevé')).toHaveLength(3);
      expect(screen.getByText('Aucun incident sur les 90 derniers jours.')).toBeInTheDocument();
      expect(screen.queryByRole('region', { name: 'Temps de réponse de l’API' })).toBeNull();
    });

    it('offers to load the history again when it fails', async () => {
      server.use(
        answersReady(),
        http.get(HISTORY_URL, () => apiErrorJson(500, 'internal_error'), { once: true })
      );
      const user = userEvent.setup();
      renderPage();

      await user.click(await screen.findByRole('button', { name: 'Réessayer' }));

      expect(await screen.findAllByText('Pas encore de relevé')).toHaveLength(3);
    });
  });

  describe('objectives', () => {
    function objectiveOf(name: string) {
      const objectives = screen.getByRole('region', { name: 'Objectifs sur 28 jours' });
      return within(objectives).getByText(name).closest('li') as HTMLElement;
    }

    it('shows each objective with the error budget it leaves', async () => {
      server.use(answersReady(), answersObjectives([AVAILABILITY, LATENCY]));

      renderPage();

      await screen.findByRole('region', { name: 'Objectifs sur 28 jours' });
      const availability = objectiveOf('Disponibilité');
      expect(
        within(availability).getByText('Objectif : 99,5 % des requêtes réussies')
      ).toBeInTheDocument();
      expect(within(availability).getByText('94 % restant')).toBeInTheDocument();
      expect(within(availability).getByText('99,97 % mesuré')).toBeInTheDocument();
      const latency = objectiveOf('Rapidité');
      expect(
        within(latency).getByText('Objectif : 95 % des requêtes en moins de 500 ms')
      ).toBeInTheDocument();
      expect(within(latency).getByText('58 % restant')).toBeInTheDocument();
    });

    it('says when a budget is used up', async () => {
      server.use(
        answersReady(),
        answersObjectives([
          {
            ...LATENCY,
            measured: 0.941,
            budgetRemaining: 0,
            budgetRemainingByDay: budgetByDay(3, 0),
          },
        ])
      );

      renderPage();

      await screen.findByRole('region', { name: 'Objectifs sur 28 jours' });
      expect(within(objectiveOf('Rapidité')).getByText('Épuisé')).toBeInTheDocument();
      expect(screen.queryByText('Disponibilité')).toBeNull();
    });

    it('leaves the section out when Cloud Monitoring has nothing to say', async () => {
      server.use(answersReady());

      renderPage();

      await screen.findByText('Tout fonctionne');
      await screen.findAllByText('Pas encore de relevé');
      expect(screen.queryByRole('region', { name: 'Objectifs sur 28 jours' })).toBeNull();
    });

    it('leaves the section out when the objectives fail to load', async () => {
      server.use(
        answersReady(),
        http.get(OBJECTIVES_URL, () => apiErrorJson(500, 'internal_error'))
      );

      renderPage();

      await screen.findAllByText('Pas encore de relevé');
      expect(screen.queryByRole('region', { name: 'Objectifs sur 28 jours' })).toBeNull();
    });
  });
});
