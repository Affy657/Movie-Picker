import type { ApiSchemas } from '@/shared/api/contract';

type AdminUsage = ApiSchemas['AdminUsageResponse'];
type AdminAccount = ApiSchemas['AdminAccountResponse'];
type AdminAccountsPage = ApiSchemas['AdminAccountsPageResponse'];
type AdminAuditEntry = ApiSchemas['AdminAuditEntryResponse'];
type AdminAuditPage = ApiSchemas['AdminAuditPageResponse'];
type AdminPhotoReport = ApiSchemas['AdminPhotoReportResponse'];
type AdminFailedNotification = ApiSchemas['AdminFailedNotificationResponse'];

export function buildAdminUsage(overrides: Partial<AdminUsage> = {}): AdminUsage {
  return {
    since: '2026-11-22',
    until: '2026-12-21',
    days: 30,
    hasCounts: true,
    accounts: { total: 52, createdInPeriod: 4 },
    members: { activeInPeriod: 17, createdInPeriod: 4, createdInPreviousPeriod: 2 },
    events: { createdInPeriod: 6, createdInPreviousPeriod: 10, finishedInPeriod: 5 },
    arrivals: { count: 21, previousCount: 21, people: 13 },
    ratings: { count: 38, previousCount: 30, people: 11 },
    funnel: [
      { step: 'opened_by_visitor', source: 'browser', value: 34 },
      { step: 'opened_by_visitor_joinable', source: 'browser', value: 29 },
      { step: 'prompt_register', source: 'browser', value: 9 },
      { step: 'signed_up_from_event', source: 'server', value: 6 },
      { step: 'joined_new_account', source: 'server', value: 5 },
    ],
    ...overrides,
  };
}

export function buildAdminAccount(overrides: Partial<AdminAccount> = {}): AdminAccount {
  return {
    id: 'acc-lea',
    handle: 'lea_m',
    displayName: 'Léa Moreau',
    maskedEmail: 'l***@gmail.com',
    emailVerified: true,
    signInMethods: ['passkey'],
    isGuest: false,
    createdAt: '2026-12-01T09:00:00Z',
    lastSeenAt: '2026-12-10T09:00:00Z',
    guestExpiresAt: null,
    suspendedAt: null,
    avatarId: '',
    avatarFrame: null,
    ...overrides,
  };
}

export function buildAdminAccountsPage(
  items: AdminAccount[],
  overrides: Partial<AdminAccountsPage> = {}
): AdminAccountsPage {
  return {
    items,
    total: items.length,
    counts: { all: 52, members: 44, guests: 8, suspended: 1 },
    nextCursor: null,
    ...overrides,
  };
}

export function buildAdminAuditEntry(overrides: Partial<AdminAuditEntry> = {}): AdminAuditEntry {
  return {
    seq: 1,
    at: '2026-12-15T09:11:00Z',
    actorUserId: 'admin-1',
    action: 'console_access_denied',
    targetUserId: null,
    targetHandle: null,
    isTargetDeleted: false,
    reason: 'email',
    traceId: null,
    previousHash: '0000',
    hash: 'abcd',
    ...overrides,
  };
}

export function buildAdminAuditPage(
  items: AdminAuditEntry[],
  overrides: Partial<AdminAuditPage> = {}
): AdminAuditPage {
  return {
    items,
    nextBefore: null,
    chain: 'intact',
    brokenAtSeq: null,
    ...overrides,
  };
}

export function buildAdminPhotoReport(overrides: Partial<AdminPhotoReport> = {}): AdminPhotoReport {
  return {
    id: 'rep-marco',
    photo: 'avatar',
    ownerId: 'acc-marco',
    ownerHandle: 'marco_b',
    ownerDisplayName: 'Marco B.',
    imagePath: '/api/v1/avatars/marco-key',
    reportCount: 2,
    firstReportedAt: '2026-12-15T10:00:00Z',
    lastReportedAt: '2026-12-17T10:00:00Z',
    ...overrides,
  };
}

export function buildAdminFailedNotification(
  overrides: Partial<AdminFailedNotification> = {}
): AdminFailedNotification {
  return {
    id: 'notif-alien',
    type: 'movieadded',
    eventId: 'evt-horreur',
    eventSlug: 'soiree-horreur',
    eventTitle: 'Soirée horreur',
    groupName: null,
    attempts: 6,
    failedAt: '2026-12-19T21:30:00Z',
    lastError: 'timeout',
    recipientsLeft: 3,
    ...overrides,
  };
}
