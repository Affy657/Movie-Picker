import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import {
  buildAdminAccount,
  buildAdminAccountsPage,
  buildAdminAuditEntry,
  buildAdminAuditPage,
  buildAdminFailedNotification,
  buildAdminPhotoReport,
  buildAdminUsage,
} from '@/test-utils/admin';
import {
  ADMIN,
  accounts,
  adminCalls as calls,
  audit,
  failedNotifications,
  passkeySession,
  renderAdmin,
  reports,
  resetAdminCalls,
  section,
  signedIn,
  usage,
} from '@/test-utils/adminConsole';
import {
  fakeAssertion,
  installFakeWebAuthn,
  PASSKEY_REQUEST_OPTIONS,
} from '@/test-utils/fakeWebAuthn';
import { apiErrorJson, apiJson } from '@/mocks/apiJson';
import { TEST_API_V1 } from '@/mocks/handlers';
import { server } from '@/mocks/server';
import { clearSessionHint, setSessionHint } from '@/features/auth/session-hint';
import type { ApiSchemas } from '@/shared/api/contract';

type Decision = { path: string; body: unknown };

let decisions: Decision[];

function decided(answer: () => Response = () => new HttpResponse(null, { status: 204 })) {
  return http.post(`${ADMIN}/:collection/:id/:verb`, async ({ request, params }) => {
    decisions.push({
      path: `${String(params.collection)}/${String(params.id)}/${String(params.verb)}`,
      body: await request.json(),
    });
    return answer();
  });
}

const MARCO = buildAdminPhotoReport();

const JULIE = buildAdminPhotoReport({
  id: 'rep-julie',
  photo: 'banner',
  ownerId: 'acc-julie',
  ownerHandle: 'julie_m',
  ownerDisplayName: 'Julie M.',
  imagePath: '/api/v1/avatars/julie-banner',
  reportCount: 1,
  firstReportedAt: '2026-12-20T10:00:00Z',
  lastReportedAt: '2026-12-20T10:00:00Z',
});

function openConsole(...overrides: Parameters<typeof server.use>) {
  server.use(
    ...overrides,
    decided(),
    signedIn(),
    passkeySession(),
    usage(buildAdminUsage()),
    reports(() => ({ items: [MARCO, JULIE] })),
    failedNotifications(),
    accounts(),
    audit()
  );
}

const ALIEN = buildAdminFailedNotification();

function withFailedNotifications(...items: ApiSchemas['AdminFailedNotificationResponse'][]) {
  return failedNotifications(() => ({ items }));
}

function reportRow(title: string) {
  const row = screen.getByText(title).closest('li');
  if (!row) throw new Error(`row ${title} not found`);
  return row;
}

async function chooseRule(user: ReturnType<typeof userEvent.setup>, dialog: HTMLElement) {
  await user.selectOptions(
    within(dialog).getByRole('combobox', { name: 'Règle enfreinte' }),
    'violent_sexual_hateful'
  );
}

function accountRow(name: string) {
  const row = screen.getByText(name).closest('li');
  if (!row) throw new Error(`row ${name} not found`);
  return row;
}

describe('AdminPage moderation', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 21, 12, 0));
    localStorage.setItem('moviepicker-locale', 'fr');
    setSessionHint();
    resetAdminCalls();
    decisions = [];
  });

  afterEach(() => {
    vi.useRealTimers();
    clearSessionHint();
    localStorage.clear();
  });

  describe('reports to handle', () => {
    it('lists each reported photo first on the page, with its owner, its count and its actions', async () => {
      openConsole();

      renderAdmin();

      await screen.findByText('Bannière de');
      expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
        'À traiter2',
        'Usage',
        'Comptes52',
        'Journal',
      ]);
      const marco = reportRow('Photo de profil de');
      expect(within(marco).getByRole('link', { name: '@marco_b' })).toHaveAttribute(
        'href',
        '/u/marco_b'
      );
      expect(marco).toHaveTextContent('Signalée 2 fois, la dernière le 17 déc.');
      expect(marco.querySelector('img')).toHaveAttribute(
        'src',
        expect.stringMatching(/\/api\/v1\/avatars\/marco-key$/)
      );
      expect(within(marco).getByRole('button', { name: 'Classer' })).toBeInTheDocument();
      expect(within(marco).getByRole('button', { name: 'Retirer la photo' })).toBeInTheDocument();

      const julie = reportRow('Bannière de');
      expect(within(julie).getByRole('link', { name: '@julie_m' })).toHaveAttribute(
        'href',
        '/u/julie_m'
      );
      expect(julie).toHaveTextContent('Signalée 1 fois, le 20 déc.');
      expect(
        within(julie).getByRole('button', { name: 'Retirer la bannière' })
      ).toBeInTheDocument();
    });

    it('says there is nothing to handle in a single line, without a heading', async () => {
      openConsole(reports());

      renderAdmin();

      expect(await screen.findByText('Rien à traiter.')).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: /^À traiter/ })).not.toBeInTheDocument();
    });

    it('keeps the reason in the dialog when the last report is no longer found', async () => {
      let gone = false;
      openConsole(
        decided(() => {
          gone = true;
          return apiErrorJson(404, 'photo_report_not_found');
        }),
        reports(() => ({ items: gone ? [] : [MARCO] }))
      );
      const user = userEvent.setup();

      renderAdmin();
      await user.click(await screen.findByRole('button', { name: 'Retirer la photo' }));
      const dialog = await screen.findByRole('dialog');
      await chooseRule(user, dialog);
      const readsBefore = calls.reports;
      await user.click(within(dialog).getByRole('button', { name: 'Retirer la photo' }));

      await waitFor(() => expect(calls.reports).toBeGreaterThan(readsBefore));
      await waitFor(() => expect(screen.queryByText('Photo de profil de')).not.toBeInTheDocument());
      expect(
        within(screen.getByRole('dialog')).getByText('Ce signalement n’existe plus.')
      ).toBeInTheDocument();
    });

    it('sends nothing until a rule is chosen, and says so under the field', async () => {
      openConsole();
      const user = userEvent.setup();

      renderAdmin();
      await user.click(await screen.findByRole('button', { name: 'Retirer la photo' }));
      const dialog = await screen.findByRole('dialog');
      const rule = within(dialog).getByRole('combobox', { name: 'Règle enfreinte' });
      expect(rule).toHaveDisplayValue('Choisir une règle');
      expect(rule).not.toBeInvalid();
      await user.click(within(dialog).getByRole('button', { name: 'Retirer la photo' }));

      expect(within(dialog).getByText('Choisissez une règle.')).toBeInTheDocument();
      expect(rule).toBeInvalid();
      expect(rule).toHaveFocus();
      expect(rule).toHaveAccessibleDescription(
        'Choisissez une règle. Citée dans l’e-mail envoyé au membre.'
      );
      expect(decisions).toEqual([]);

      await user.selectOptions(rule, 'illegal');
      expect(within(dialog).queryByText('Choisissez une règle.')).not.toBeInTheDocument();
      expect(rule).not.toBeInvalid();
      await user.click(within(dialog).getByRole('button', { name: 'Retirer la photo' }));
      await waitFor(() =>
        expect(decisions).toEqual([{ path: 'reports/rep-marco/remove', body: { rule: 'illegal' } }])
      );
    });

    it('keeps the rest of the console when the reports fail, with a retry', async () => {
      openConsole(http.get(`${ADMIN}/reports`, () => apiErrorJson(500, 'internal_error')));

      renderAdmin();

      expect(
        await screen.findByText('Les signalements n’ont pas pu être chargés.')
      ).toBeInTheDocument();
      expect(await screen.findByText('@lea_m')).toBeInTheDocument();
    });

    it('removes a photo under the rule and note chosen, then reads the console again', async () => {
      openConsole();
      const user = userEvent.setup();

      renderAdmin();
      await user.click(
        within(await screen.findByRole('list', { name: 'À traiter' })).getByRole('button', {
          name: 'Retirer la photo',
        })
      );

      const dialog = await screen.findByRole('dialog', {
        name: 'Retirer la photo de profil de @marco_b',
      });
      expect(dialog).toHaveTextContent(
        'La photo est effacée tout de suite. @marco_b reçoit un e-mail avec le motif et l’adresse pour contester, et les 2 membres qui l’ont signalée apprennent qu’elle a été retirée.'
      );
      const rule = within(dialog).getByRole('combobox', { name: 'Règle enfreinte' });
      expect(
        within(rule)
          .getAllByRole('option')
          .map((option) => option.textContent)
      ).toEqual([
        '1. Image violente, sexuelle ou haineuse',
        '2. Personne montrée sans son accord, ou donnée personnelle',
        '3. Se fait passer pour quelqu’un d’autre',
        '4. Contenu interdit par la loi',
      ]);
      expect(rule).toHaveAccessibleDescription('Citée dans l’e-mail envoyé au membre.');
      const note = within(dialog).getByRole('textbox', { name: 'Note facultative' });
      expect(note).toHaveAttribute('maxlength', '300');
      expect(note).toHaveAccessibleDescription('Inscrite au journal, visible par vous seul.');

      await user.selectOptions(rule, 'person_without_consent');
      await user.type(note, 'Adresse visible');
      const readsBefore = { reports: calls.reports, audit: calls.audit.length };
      await user.click(within(dialog).getByRole('button', { name: 'Retirer la photo' }));

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(decisions).toEqual([
        {
          path: 'reports/rep-marco/remove',
          body: { rule: 'person_without_consent', note: 'Adresse visible' },
        },
      ]);
      await waitFor(() => expect(calls.reports).toBeGreaterThan(readsBefore.reports));
      await waitFor(() => expect(calls.audit.length).toBeGreaterThan(readsBefore.audit));
    });

    it('says the single reporter of a banner learns it was removed, and sends no blank note', async () => {
      openConsole();
      const user = userEvent.setup();

      renderAdmin();
      await user.click(await screen.findByRole('button', { name: 'Retirer la bannière' }));

      const dialog = await screen.findByRole('dialog', {
        name: 'Retirer la bannière de @julie_m',
      });
      expect(dialog).toHaveTextContent(
        'La bannière est effacée tout de suite. @julie_m reçoit un e-mail avec le motif et l’adresse pour contester, et le membre qui l’a signalée apprend qu’elle a été retirée.'
      );
      await chooseRule(user, dialog);
      await user.type(within(dialog).getByRole('textbox', { name: 'Note facultative' }), '   ');
      await user.click(within(dialog).getByRole('button', { name: 'Retirer la bannière' }));

      await waitFor(() => expect(decisions).toHaveLength(1));
      expect(decisions[0]).toEqual({
        path: 'reports/rep-julie/remove',
        body: { rule: 'violent_sexual_hateful' },
      });
    });

    it('keeps the dialog open with the reason when the removal is refused, and reads the reports again', async () => {
      openConsole(decided(() => apiErrorJson(409, 'reported_photo_changed')));
      const user = userEvent.setup();

      renderAdmin();
      await user.click(await screen.findByRole('button', { name: 'Retirer la photo' }));
      const dialog = await screen.findByRole('dialog');
      await chooseRule(user, dialog);
      const readsBefore = calls.reports;
      await user.click(within(dialog).getByRole('button', { name: 'Retirer la photo' }));

      expect(
        await within(dialog).findByText(
          'Le membre a changé cette photo depuis le signalement : rien n’a été retiré.'
        )
      ).toBeInTheDocument();
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      await waitFor(() => expect(calls.reports).toBeGreaterThan(readsBefore));
    });

    it('drops the stale row when the report is no longer found, and keeps the reason in the dialog', async () => {
      let gone = false;
      openConsole(
        decided(() => {
          gone = true;
          return apiErrorJson(404, 'photo_report_not_found');
        }),
        reports(() => ({ items: gone ? [JULIE] : [MARCO, JULIE] }))
      );
      const user = userEvent.setup();

      renderAdmin();
      const list = await screen.findByRole('list', { name: 'À traiter' });
      await user.click(within(list).getByRole('button', { name: 'Retirer la photo' }));
      const dialog = await screen.findByRole('dialog');
      await chooseRule(user, dialog);
      await user.click(within(dialog).getByRole('button', { name: 'Retirer la photo' }));

      await waitFor(() => expect(list.querySelectorAll('li')).toHaveLength(1));
      expect(
        within(screen.getByRole('dialog')).getByText('Ce signalement n’existe plus.')
      ).toBeInTheDocument();
    });

    it('asks for a fresh passkey when the action window is over, then lets the action through', async () => {
      const webAuthn = installFakeWebAuthn();
      webAuthn.get.mockResolvedValue(fakeAssertion());
      let passkeyUsed = false;
      openConsole(
        decided(() =>
          passkeyUsed
            ? new HttpResponse(null, { status: 204 })
            : apiErrorJson(403, 'reauthentication_required')
        ),
        http.post(`${TEST_API_V1}/auth/passkeys/sign-in/options`, () =>
          apiJson<'PasskeyOptionsResponse'>({ options: PASSKEY_REQUEST_OPTIONS, token: 'tok' })
        ),
        http.post(`${TEST_API_V1}/auth/passkeys/sign-in`, () => {
          passkeyUsed = true;
          return apiJson<'PasskeySignInResponse'>({
            userId: 'u1',
            displayName: 'Léa',
            passkeyId: 'pk1',
          });
        })
      );
      const user = userEvent.setup();

      renderAdmin();
      await user.click(await screen.findByRole('button', { name: 'Retirer la photo' }));
      const dialog = await screen.findByRole('dialog');
      await chooseRule(user, dialog);
      await user.click(within(dialog).getByRole('button', { name: 'Retirer la photo' }));

      expect(
        await within(dialog).findByText(
          'Les actions de la console demandent une passkey utilisée il y a moins de 10 minutes.'
        )
      ).toBeInTheDocument();
      await user.click(within(dialog).getByRole('button', { name: 'Me reconnecter par passkey' }));
      await user.click(await within(dialog).findByRole('button', { name: 'Retirer la photo' }));

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(decisions.map((decision) => decision.path)).toEqual([
        'reports/rep-marco/remove',
        'reports/rep-marco/remove',
      ]);
      webAuthn.restore();
    });

    it('keeps a photo after confirmation, with an empty body', async () => {
      openConsole();
      const user = userEvent.setup();

      renderAdmin();
      const [dismissMarco] = within(
        await screen.findByRole('list', { name: 'À traiter' })
      ).getAllByRole('button', { name: 'Classer' });
      if (!dismissMarco) throw new Error('dismiss button not found');
      await user.click(dismissMarco);
      const dialog = await screen.findByRole('dialog', { name: 'Classer ce signalement ?' });
      expect(dialog).toHaveTextContent(
        'La photo reste en ligne. Les membres qui l’ont signalée apprennent qu’elle a été examinée et gardée.'
      );
      await user.click(within(dialog).getByRole('button', { name: 'Classer' }));

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(decisions).toEqual([{ path: 'reports/rep-marco/dismiss', body: {} }]);
    });

    it('says why a report could not be dismissed', async () => {
      openConsole(decided(() => apiErrorJson(409, 'photo_report_decided')));
      const user = userEvent.setup();

      renderAdmin();
      const [, dismissJulie] = await screen.findAllByRole('button', { name: 'Classer' });
      if (!dismissJulie) throw new Error('dismiss button not found');
      await user.click(dismissJulie);
      const dialog = await screen.findByRole('dialog', { name: 'Classer ce signalement ?' });
      expect(dialog).toHaveTextContent('La bannière reste en ligne.');
      const readsBefore = { reports: calls.reports, audit: calls.audit.length };
      await user.click(within(dialog).getByRole('button', { name: 'Classer' }));

      expect(
        await within(dialog).findByText('Ce signalement a déjà été traité.')
      ).toBeInTheDocument();
      await waitFor(() => expect(calls.reports).toBeGreaterThan(readsBefore.reports));
      await waitFor(() => expect(calls.audit.length).toBeGreaterThan(readsBefore.audit));
    });
  });

  describe('failed notifications', () => {
    it('lists each failed notification after the reports, counted with them', async () => {
      openConsole(
        withFailedNotifications(
          ALIEN,
          buildAdminFailedNotification({
            id: 'notif-poll',
            type: 'grouppoll',
            eventSlug: null,
            eventTitle: null,
            groupName: 'Ciné du jeudi',
            attempts: 0,
            lastError: null,
          })
        )
      );

      renderAdmin();

      const list = await screen.findByRole('list', { name: 'À traiter' });
      await within(list).findByText('Film proposé, Soirée horreur');
      expect(screen.getAllByRole('heading', { level: 2 })[0]).toHaveTextContent('À traiter4');
      expect(
        within(list)
          .getAllByRole('listitem')
          .map((row) => row.querySelector('p')?.textContent)
      ).toEqual([
        'Photo de profil de @marco_b',
        'Bannière de @julie_m',
        'Film proposé, Soirée horreur',
        'Sondage de groupe, Ciné du jeudi',
      ]);
      const alien = reportRow('Film proposé, Soirée horreur');
      expect(alien).toHaveTextContent('Abandonnée après 6 essais le 19 déc. : délai dépassé');
      expect(within(alien).getByRole('button', { name: 'Écarter' })).toBeInTheDocument();
      expect(within(alien).getByRole('button', { name: 'Relancer' })).toBeInTheDocument();
      expect(reportRow('Sondage de groupe, Ciné du jeudi')).toHaveTextContent(
        'Abandonnée sans essai le 19 déc.'
      );
    });

    it('says there is nothing to handle only when neither list has anything', async () => {
      openConsole(reports(), withFailedNotifications(ALIEN));

      renderAdmin();

      expect(await screen.findByText('Film proposé, Soirée horreur')).toBeInTheDocument();
      expect(screen.queryByText('Rien à traiter.')).not.toBeInTheDocument();
    });

    it('keeps the reports when the failed notifications cannot be read', async () => {
      openConsole(
        http.get(`${ADMIN}/notifications/failed`, () => apiErrorJson(500, 'internal_error'))
      );

      renderAdmin();

      expect(
        await screen.findByText('Les notifications en échec n’ont pas pu être chargées.')
      ).toBeInTheDocument();
      expect(await screen.findByText('Bannière de')).toBeInTheDocument();
      expect(screen.queryByText('Rien à traiter.')).not.toBeInTheDocument();
    });

    it('resends a notification straight away, then reads the console again', async () => {
      openConsole(withFailedNotifications(ALIEN));
      const user = userEvent.setup();

      renderAdmin();
      await screen.findByText('Film proposé, Soirée horreur');
      const row = reportRow('Film proposé, Soirée horreur');
      const readsBefore = { notifications: calls.notifications, audit: calls.audit.length };
      await user.click(within(row).getByRole('button', { name: 'Relancer' }));

      await waitFor(() =>
        expect(decisions).toEqual([{ path: 'notifications/notif-alien/resend', body: {} }])
      );
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      await waitFor(() => expect(calls.notifications).toBeGreaterThan(readsBefore.notifications));
      await waitFor(() => expect(calls.audit.length).toBeGreaterThan(readsBefore.audit));
    });

    it('keeps saying why a notification could not be resent once the list read again has dropped it', async () => {
      openConsole(
        failedNotifications(() => ({ items: decisions.length === 0 ? [ALIEN] : [] })),
        decided(() => apiErrorJson(409, 'notification_event_gone'))
      );
      const user = userEvent.setup();

      renderAdmin();
      const resend = await screen.findByRole('button', { name: 'Relancer' });
      const readsBefore = calls.notifications;
      await user.click(resend);

      await waitFor(() => expect(calls.notifications).toBeGreaterThan(readsBefore));
      await waitFor(() =>
        expect(screen.queryByText('Film proposé, Soirée horreur')).not.toBeInTheDocument()
      );
      const todo = section('À traiter');
      expect(within(todo).getByRole('alert')).toHaveTextContent(
        'La soirée de cette notification n’existe plus : la notification a été écartée.'
      );
      await user.click(within(todo).getByRole('button', { name: 'Fermer' }));
      expect(within(todo).queryByRole('alert')).not.toBeInTheDocument();
    });

    it('refuses to resend a notification about a night that has started, and says so above the list', async () => {
      openConsole(
        withFailedNotifications(ALIEN),
        decided(() => apiErrorJson(409, 'notification_event_past'))
      );
      const user = userEvent.setup();

      renderAdmin();
      await user.click(await screen.findByRole('button', { name: 'Relancer' }));

      const todo = section('À traiter');
      expect(await within(todo).findByRole('alert')).toHaveTextContent(
        'La soirée de cette notification a déjà commencé : la relancer ne servirait plus à rien.'
      );
      expect(within(reportRow('Film proposé, Soirée horreur')).queryByRole('alert')).toBeNull();
    });

    it('clears the reason a resend failed when the next resend starts', async () => {
      let answer = () => apiErrorJson(409, 'notification_not_failed');
      openConsole(
        withFailedNotifications(ALIEN),
        decided(() => answer())
      );
      const user = userEvent.setup();

      renderAdmin();
      await user.click(await screen.findByRole('button', { name: 'Relancer' }));
      const todo = section('À traiter');
      await within(todo).findByRole('alert');
      answer = () => new HttpResponse(null, { status: 204 });
      await user.click(
        within(reportRow('Film proposé, Soirée horreur')).getByRole('button', { name: 'Relancer' })
      );

      await waitFor(() => expect(decisions).toHaveLength(2));
      expect(within(todo).queryByRole('alert')).not.toBeInTheDocument();
    });

    it('asks for a fresh passkey before resending when the action window is over', async () => {
      const webAuthn = installFakeWebAuthn();
      webAuthn.get.mockResolvedValue(fakeAssertion());
      let passkeyUsed = false;
      openConsole(
        withFailedNotifications(ALIEN),
        decided(() =>
          passkeyUsed
            ? new HttpResponse(null, { status: 204 })
            : apiErrorJson(403, 'reauthentication_required')
        ),
        http.post(`${TEST_API_V1}/auth/passkeys/sign-in/options`, () =>
          apiJson<'PasskeyOptionsResponse'>({ options: PASSKEY_REQUEST_OPTIONS, token: 'tok' })
        ),
        http.post(`${TEST_API_V1}/auth/passkeys/sign-in`, () => {
          passkeyUsed = true;
          return apiJson<'PasskeySignInResponse'>({
            userId: 'u1',
            displayName: 'Léa',
            passkeyId: 'pk1',
          });
        })
      );
      const user = userEvent.setup();

      renderAdmin();
      await user.click(await screen.findByRole('button', { name: 'Relancer' }));
      const row = reportRow('Film proposé, Soirée horreur');

      expect(
        await within(row).findByText(
          'Les actions de la console demandent une passkey utilisée il y a moins de 10 minutes.'
        )
      ).toBeInTheDocument();
      await user.click(within(row).getByRole('button', { name: 'Me reconnecter par passkey' }));
      await user.click(await within(row).findByRole('button', { name: 'Relancer' }));

      await waitFor(() => expect(decisions).toHaveLength(2));
      expect(decisions.map((decision) => decision.path)).toEqual([
        'notifications/notif-alien/resend',
        'notifications/notif-alien/resend',
      ]);
      webAuthn.restore();
    });

    it('dismisses a notification after confirmation, with an empty body', async () => {
      openConsole(withFailedNotifications(ALIEN));
      const user = userEvent.setup();

      renderAdmin();
      await user.click(await screen.findByRole('button', { name: 'Écarter' }));
      const dialog = await screen.findByRole('dialog', { name: 'Écarter cette notification ?' });
      expect(dialog).toHaveTextContent('Elle ne sera plus envoyée.');
      await user.click(within(dialog).getByRole('button', { name: 'Écarter' }));

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(decisions).toEqual([{ path: 'notifications/notif-alien/dismiss', body: {} }]);
    });

    it('names the two notification decisions in the journal, with the kind of notification', async () => {
      openConsole(
        audit(() =>
          buildAdminAuditPage([
            buildAdminAuditEntry({
              seq: 3,
              action: 'admin_notification_dismissed',
              reason: 'notification=n3 type=movieadded event=e2 cause=event_gone',
            }),
            buildAdminAuditEntry({
              seq: 2,
              action: 'admin_notification_dismissed',
              reason: 'notification=n1 type=eventdatechanged event=e1',
            }),
            buildAdminAuditEntry({
              seq: 1,
              action: 'admin_notification_resent',
              reason: 'notification=n2 type=movieadded event=e1 note=deuxième essai',
            }),
          ])
        )
      );

      renderAdmin();

      await screen.findAllByText('Notification écartée');
      const journal = section('Journal');
      expect(within(journal).getByText('Date changée')).toBeInTheDocument();
      expect(within(journal).getByText('Film proposé, Soirée supprimée')).toBeInTheDocument();
      expect(within(journal).getByText('Notification relancée')).toBeInTheDocument();
      expect(within(journal).getByText('Film proposé')).toBeInTheDocument();
      expect(within(journal).getByText('Note : deuxième essai')).toBeInTheDocument();
    });
  });

  describe('account actions', () => {
    function threeAccounts(suspendedAt: string | null = null) {
      return accounts(() =>
        buildAdminAccountsPage([
          buildAdminAccount({ suspendedAt }),
          buildAdminAccount({ id: 'u1', handle: 'admin_me', displayName: 'Moi' }),
          buildAdminAccount({
            id: 'acc-camille',
            handle: null,
            displayName: 'Camille',
            maskedEmail: null,
            signInMethods: [],
            isGuest: true,
          }),
        ])
      );
    }

    it('offers the profile and a suspension for a member, nothing for a guest or for yourself', async () => {
      openConsole(threeAccounts());
      const user = userEvent.setup();

      renderAdmin();
      await screen.findByText('@lea_m');
      expect(
        within(accountRow('@admin_me')).queryByRole('button', { name: /^Actions pour/ })
      ).not.toBeInTheDocument();
      expect(within(accountRow('Camille')).queryByRole('button')).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Actions pour @lea_m' }));
      expect(screen.getByRole('menuitem', { name: 'Voir le profil' })).toHaveAttribute(
        'href',
        '/u/lea_m'
      );
      expect(screen.getByRole('menuitem', { name: 'Suspendre' })).toBeInTheDocument();
    });

    it('suspends a member under the rule chosen, then reads the accounts again', async () => {
      openConsole(threeAccounts());
      const user = userEvent.setup();

      renderAdmin();
      await user.click(await screen.findByRole('button', { name: 'Actions pour @lea_m' }));
      await user.click(screen.getByRole('menuitem', { name: 'Suspendre' }));

      const dialog = await screen.findByRole('dialog', { name: 'Suspendre @lea_m' });
      expect(dialog).toHaveTextContent(
        'Ses sessions sont fermées tout de suite, la connexion lui est refusée et son profil est caché jusqu’à la réactivation. Ses soirées, listes et notes restent en place. @lea_m reçoit un e-mail avec le motif et l’adresse pour contester.'
      );
      const rule = within(dialog).getByRole('combobox', { name: 'Règle enfreinte' });
      expect(within(rule).getAllByRole('option')).toHaveLength(5);
      expect(rule).toHaveDisplayValue('Choisir une règle');
      await user.selectOptions(rule, '5. Compte de spam ou automatisé');
      await user.type(
        within(dialog).getByRole('textbox', { name: 'Note facultative' }),
        'Comptes en série'
      );
      const searchesBefore = calls.accounts.length;
      await user.click(within(dialog).getByRole('button', { name: 'Suspendre' }));

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(decisions).toEqual([
        {
          path: 'accounts/acc-lea/suspend',
          body: { rule: 'spam_or_bot', note: 'Comptes en série' },
        },
      ]);
      await waitFor(() => expect(calls.accounts.length).toBeGreaterThan(searchesBefore));
    });

    it('shows the refusal of an administrator suspension in the dialog', async () => {
      openConsole(
        threeAccounts(),
        decided(() => apiErrorJson(409, 'cannot_suspend_admin'))
      );
      const user = userEvent.setup();

      renderAdmin();
      await user.click(await screen.findByRole('button', { name: 'Actions pour @lea_m' }));
      await user.click(screen.getByRole('menuitem', { name: 'Suspendre' }));
      const dialog = await screen.findByRole('dialog', { name: 'Suspendre @lea_m' });
      await chooseRule(user, dialog);
      await user.click(within(dialog).getByRole('button', { name: 'Suspendre' }));

      expect(
        await within(dialog).findByText(
          'Un compte administrateur ne se suspend pas depuis la console.'
        )
      ).toBeInTheDocument();
    });

    it('marks a suspended member and reactivates it after confirmation', async () => {
      openConsole(threeAccounts(new Date(2026, 11, 15, 9, 12).toISOString()));
      const user = userEvent.setup();

      renderAdmin();
      await screen.findByText('@lea_m');
      const lea = accountRow('@lea_m');
      expect(within(lea).getByText('Suspendu')).toBeInTheDocument();
      expect(lea).toHaveTextContent('Suspendu le 15 déc.');
      expect(lea).not.toHaveTextContent('Vu le');
      expect(
        within(lea).queryByRole('button', { name: 'Actions pour @lea_m' })
      ).not.toBeInTheDocument();

      await user.click(within(lea).getByRole('button', { name: 'Réactiver' }));
      const dialog = await screen.findByRole('dialog', { name: 'Réactiver @lea_m ?' });
      expect(dialog).toHaveTextContent(
        'La connexion lui est de nouveau permise. @lea_m reçoit un e-mail.'
      );
      await user.click(within(dialog).getByRole('button', { name: 'Réactiver' }));

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(decisions).toEqual([{ path: 'accounts/acc-lea/reactivate', body: {} }]);
    });

    it('reads the accounts again when the member was reactivated meanwhile', async () => {
      openConsole(
        decided(() => apiErrorJson(409, 'account_not_suspended')),
        threeAccounts(new Date(2026, 11, 15, 9, 12).toISOString())
      );
      const user = userEvent.setup();

      renderAdmin();
      await screen.findByText('@lea_m');
      await user.click(within(accountRow('@lea_m')).getByRole('button', { name: 'Réactiver' }));
      const dialog = await screen.findByRole('dialog', { name: 'Réactiver @lea_m ?' });
      const readsBefore = calls.accounts.length;
      await user.click(within(dialog).getByRole('button', { name: 'Réactiver' }));

      await waitFor(() => expect(calls.accounts.length).toBeGreaterThan(readsBefore));
      expect(screen.getByRole('dialog', { name: 'Réactiver @lea_m ?' })).toBeInTheDocument();
    });
  });

  describe('journal of decisions', () => {
    type Action = ApiSchemas['AdminAuditEntryResponse']['action'];

    it.each<[Action, string | null, string, string | null]>([
      [
        'admin_photo_removed',
        'kind=avatar key=k1 rule=impersonation note=Faux profil de Léa',
        'Photo retirée',
        'Photo de profil, 3. Se fait passer pour quelqu’un d’autre',
      ],
      ['admin_photo_dismissed', 'kind=banner key=k2', 'Signalement classé', 'Bannière'],
      [
        'admin_account_suspended',
        'rule=spam_or_bot',
        'Compte suspendu',
        '5. Compte de spam ou automatisé',
      ],
      ['admin_account_reactivated', null, 'Compte réactivé', null],
    ])('names %s and its rule', async (action, reason, title, detail) => {
      openConsole(audit(() => buildAdminAuditPage([buildAdminAuditEntry({ action, reason })])));

      renderAdmin();

      await screen.findByText(title);
      const entry = within(section('Journal')).getByRole('listitem');
      if (detail) expect(entry).toHaveTextContent(detail);
      expect(entry).not.toHaveTextContent('Session ouverte');
    });

    it('names the member a decision is about, with a link to the profile', async () => {
      openConsole(
        audit(() =>
          buildAdminAuditPage([
            buildAdminAuditEntry({
              action: 'admin_account_suspended',
              reason: 'rule=spam_or_bot',
              targetUserId: 'acc-tom',
              targetHandle: 'tom_r',
            }),
          ])
        )
      );

      renderAdmin();

      const profile = await screen.findByRole('link', { name: '@tom_r' });
      expect(profile).toHaveAttribute('href', '/u/tom_r');
      expect(profile.closest('p')).toHaveTextContent('Compte suspendu, @tom_r');
      expect(section('Journal')).toContainElement(profile);
    });

    it('says the account a decision is about was deleted since', async () => {
      openConsole(
        audit(() =>
          buildAdminAuditPage([
            buildAdminAuditEntry({
              action: 'admin_photo_dismissed',
              reason: 'kind=avatar key=k1',
              targetUserId: 'acc-gone',
              isTargetDeleted: true,
            }),
          ])
        )
      );

      renderAdmin();

      expect(await screen.findByText('Signalement classé, compte supprimé')).toBeInTheDocument();
      expect(within(section('Journal')).queryByRole('link')).not.toBeInTheDocument();
    });

    it('shows the note written with a decision', async () => {
      openConsole(
        audit(() =>
          buildAdminAuditPage([
            buildAdminAuditEntry({
              action: 'admin_account_suspended',
              reason: 'rule=illegal note=A remis la photo',
            }),
          ])
        )
      );

      renderAdmin();

      expect(await screen.findByText('Note : A remis la photo')).toBeInTheDocument();
    });
  });
});
