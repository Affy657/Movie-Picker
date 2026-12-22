import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { http } from 'msw';
import AdminPage from '@/app/pages/admin/AdminPage';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { buildUserProfile } from '@/test-utils/userProfile';
import { buildAdminAccount, buildAdminAccountsPage, buildAdminAuditPage } from '@/test-utils/admin';
import { apiJson } from '@/mocks/apiJson';
import { TEST_API_V1 } from '@/mocks/handlers';
import type { ApiSchemas } from '@/shared/api/contract';

export const ADMIN = `${TEST_API_V1}/admin`;

export type AccountSearch = ApiSchemas['AdminAccountsSearchRequest'];

type AccountSearchCall = { body: AccountSearch; url: URL; contentType: string | null };

type AdminCalls = {
  session: number;
  usage: number;
  reports: number;
  notifications: number;
  accounts: AccountSearchCall[];
  audit: URL[];
};

export const adminCalls: AdminCalls = {
  session: 0,
  usage: 0,
  reports: 0,
  notifications: 0,
  accounts: [],
  audit: [],
};

export function resetAdminCalls() {
  adminCalls.session = 0;
  adminCalls.usage = 0;
  adminCalls.reports = 0;
  adminCalls.notifications = 0;
  adminCalls.accounts = [];
  adminCalls.audit = [];
}

export function signedIn(isAdmin = true) {
  return http.get(`${TEST_API_V1}/auth/me`, () =>
    apiJson<'UserProfileResponse'>(buildUserProfile({ isAdmin }))
  );
}

export function passkeySession(writableUntil: string | null = null) {
  return http.get(`${ADMIN}/session`, () => {
    adminCalls.session++;
    return apiJson<'AdminSessionResponse'>({ authMethod: 'passkey', writableUntil });
  });
}

export function usage(payload: ApiSchemas['AdminUsageResponse']) {
  return http.get(`${ADMIN}/usage`, () => {
    adminCalls.usage++;
    return apiJson<'AdminUsageResponse'>(payload);
  });
}

export function reports(
  answer: () => ApiSchemas['AdminPhotoReportsResponse'] = () => ({ items: [] })
) {
  return http.get(`${ADMIN}/reports`, () => {
    adminCalls.reports++;
    return apiJson<'AdminPhotoReportsResponse'>(answer());
  });
}

export function failedNotifications(
  answer: () => ApiSchemas['AdminFailedNotificationsResponse'] = () => ({ items: [] })
) {
  return http.get(`${ADMIN}/notifications/failed`, () => {
    adminCalls.notifications++;
    return apiJson<'AdminFailedNotificationsResponse'>(answer());
  });
}

export function accounts(
  answer: (body: AccountSearch) => ApiSchemas['AdminAccountsPageResponse'] = () =>
    buildAdminAccountsPage([buildAdminAccount()])
) {
  return http.post(`${ADMIN}/accounts/search`, async ({ request }) => {
    const body = (await request.json()) as AccountSearch;
    adminCalls.accounts.push({
      body,
      url: new URL(request.url),
      contentType: request.headers.get('content-type'),
    });
    return apiJson<'AdminAccountsPageResponse'>(answer(body));
  });
}

export function audit(
  answer: (url: URL) => ApiSchemas['AdminAuditPageResponse'] = () => buildAdminAuditPage([])
) {
  return http.get(`${ADMIN}/audit`, ({ request }) => {
    const url = new URL(request.url);
    adminCalls.audit.push(url);
    return apiJson<'AdminAuditPageResponse'>(answer(url));
  });
}

export function renderAdmin() {
  return render(
    <AppTestProviders>
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route path="/admin" element={<AdminPage />} />
        </Routes>
      </MemoryRouter>
    </AppTestProviders>
  );
}

export function section(name: string) {
  const heading = screen.getByRole('heading', { name: new RegExp(`^${name}`) });
  const region = heading.closest('section');
  if (!region) throw new Error(`section ${name} not found`);
  return region;
}
