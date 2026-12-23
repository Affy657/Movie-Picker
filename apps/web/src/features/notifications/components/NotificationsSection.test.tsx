import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import NotificationsSection from '@/features/notifications/components/NotificationsSection';
import { usePushNotifications } from '@/features/notifications/hooks/usePushNotifications';
import {
  isIosRuntime,
  isStandaloneRuntime,
  usePwaInstallClick,
} from '@/shared/hooks/usePwaInstall';
import {
  fetchNotificationPreferences,
  patchNotificationPreferences,
  type NotificationPreferences,
} from '@/features/notifications/api/notificationsApi';

vi.mock('@/shared/i18n', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('@/features/notifications/hooks/usePushNotifications', () => ({
  usePushNotifications: vi.fn(),
}));

vi.mock('@/features/notifications/api/notificationsApi', () => ({
  fetchNotificationPreferences: vi.fn(),
  patchNotificationPreferences: vi.fn(),
}));

const authState = vi.hoisted(() => ({ isAdmin: false }));

vi.mock('@/features/auth/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { isAdmin: authState.isAdmin } }),
}));

vi.mock('@/shared/hooks/usePwaInstall', () => ({
  usePwaInstallClick: vi.fn(),
  isIosRuntime: vi.fn(() => false),
  isStandaloneRuntime: vi.fn(() => false),
}));

vi.mock('@/shared/components/InstallPwaDialog', () => ({
  default: ({ mode }: { mode: string }) => <div role="dialog">guide:{mode}</div>,
}));

const mockUsePush = vi.mocked(usePushNotifications);
const mockInstallClick = vi.mocked(usePwaInstallClick);
const installState = (overrides: Partial<ReturnType<typeof usePwaInstallClick>> = {}) => ({
  shouldShow: true,
  mode: 'ios' as const,
  guideOpen: false,
  guideMode: 'ios' as const,
  onClick: vi.fn().mockResolvedValue(undefined),
  closeGuide: vi.fn(),
  ...overrides,
});
const mockFetchPrefs = vi.mocked(fetchNotificationPreferences);
const mockPatchPrefs = vi.mocked(patchNotificationPreferences);

const pushState = (overrides: Partial<ReturnType<typeof usePushNotifications>> = {}) => ({
  supported: true,
  permission: 'granted' as const,
  subscribed: false,
  loading: false,
  error: null,
  subscribe: vi.fn(),
  unsubscribe: vi.fn(),
  ...overrides,
});

const allPrefs: NotificationPreferences = {
  preferences: [
    { type: 'participantjoined', enabled: true },
    { type: 'movieadded', enabled: false },
    { type: 'moviepicked', enabled: true },
    { type: 'moviepickedmanually', enabled: true },
    { type: 'eventdeleted', enabled: true },
    { type: 'eventdatechanged', enabled: true },
    { type: 'eventreminder1h', enabled: true },
    { type: 'eventreminder24h', enabled: true },
    { type: 'eventinvitation', enabled: true },
    { type: 'listinvitation', enabled: true },
    { type: 'groupinvitation', enabled: true },
    { type: 'groupnight', enabled: true },
    { type: 'grouppoll', enabled: true },
    { type: 'yearreview', enabled: true },
    { type: 'removedfromevent', enabled: true },
    { type: 'hostrolereceived', enabled: true },
    { type: 'newfollower', enabled: true },
    { type: 'eventpending', enabled: true },
    { type: 'letterboxdreconciliationpending', enabled: true },
    { type: 'ratingreminder', enabled: true },
    { type: 'streamingarrival', enabled: true },
    { type: 'photoreported', enabled: true },
    { type: 'notificationfailed', enabled: true },
    { type: 'accountcreated', enabled: false },
    { type: 'moderationemailfailed', enabled: true },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  authState.isAdmin = false;
  mockInstallClick.mockReturnValue(installState());
  mockFetchPrefs.mockResolvedValue(allPrefs);
  vi.mocked(isIosRuntime).mockReturnValue(false);
  vi.mocked(isStandaloneRuntime).mockReturnValue(false);
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('NotificationsSection', () => {
  it('keeps the administration preferences away from members', async () => {
    mockUsePush.mockReturnValue(pushState());

    render(<NotificationsSection />);

    await screen.findByRole('switch', { name: 'notifications.prefNewFollower' });
    expect(
      screen.queryByRole('heading', { name: 'notifications.groupAdmin' })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('switch', { name: 'notifications.prefPhotoReported' })
    ).not.toBeInTheDocument();
  });

  it('offers an administrator a last group for everything the console tells', async () => {
    authState.isAdmin = true;
    mockUsePush.mockReturnValue(pushState());

    render(<NotificationsSection />);

    expect(
      await screen.findByRole('switch', { name: 'notifications.prefPhotoReported' })
    ).toBeChecked();
    expect(
      screen.getByRole('switch', { name: 'notifications.prefNotificationFailed' })
    ).toBeChecked();
    expect(
      screen.getByRole('switch', { name: 'notifications.prefAccountCreated' })
    ).not.toBeChecked();
    expect(
      screen.getByRole('switch', { name: 'notifications.prefModerationEmailFailed' })
    ).toBeChecked();
    const headings = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(headings.at(-1)).toBe('notifications.groupAdmin');
  });

  it('shows the unsupported hint instead of the push toggle when push is unavailable', () => {
    mockUsePush.mockReturnValue(pushState({ supported: false, permission: 'unsupported' }));

    render(<NotificationsSection />);

    expect(screen.getByText('notifications.unsupported')).toBeInTheDocument();
    expect(
      screen.queryByRole('switch', { name: 'notifications.enableButton' })
    ).not.toBeInTheDocument();
  });

  it('still loads and renders the preference toggles when push is unavailable', async () => {
    mockUsePush.mockReturnValue(pushState({ supported: false, permission: 'unsupported' }));

    render(<NotificationsSection />);

    expect(
      await screen.findByRole('switch', { name: 'notifications.prefNewFollower' })
    ).toBeInTheDocument();
    expect(mockFetchPrefs).toHaveBeenCalled();
    expect(screen.getAllByRole('switch')).toHaveLength(24);
  });

  it('on an iPhone in Safari, points to the home screen and opens the install guide', async () => {
    mockUsePush.mockReturnValue(pushState({ supported: false, permission: 'unsupported' }));
    vi.mocked(isIosRuntime).mockReturnValue(true);
    const install = installState();
    mockInstallClick.mockReturnValue(install);
    const user = userEvent.setup();

    render(<NotificationsSection />);

    expect(screen.getByText('notifications.unsupportedIos')).toBeInTheDocument();
    expect(screen.queryByText('notifications.unsupported')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'pwaInstall.trigger' }));
    expect(install.onClick).toHaveBeenCalledTimes(1);
    expect(mockInstallClick).toHaveBeenCalledWith('notifications');
  });

  it('on an iPhone in Safari, shows the guide once it is open', () => {
    mockUsePush.mockReturnValue(pushState({ supported: false, permission: 'unsupported' }));
    vi.mocked(isIosRuntime).mockReturnValue(true);
    mockInstallClick.mockReturnValue(installState({ guideOpen: true }));

    render(<NotificationsSection />);

    expect(screen.getByRole('dialog')).toHaveTextContent('guide:ios');
  });

  it('keeps the generic hint in the app installed on an iPhone that cannot push', () => {
    mockUsePush.mockReturnValue(pushState({ supported: false, permission: 'unsupported' }));
    vi.mocked(isIosRuntime).mockReturnValue(true);
    vi.mocked(isStandaloneRuntime).mockReturnValue(true);

    render(<NotificationsSection />);

    expect(screen.getByText('notifications.unsupported')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'pwaInstall.trigger' })).not.toBeInTheDocument();
  });

  it('lists the invitation to a list among the social preferences, after the night one', async () => {
    mockUsePush.mockReturnValue(pushState({ subscribed: false }));

    render(<NotificationsSection />);

    const listInvitation = await screen.findByRole('switch', {
      name: 'notifications.prefListInvitation',
    });
    const group = listInvitation.closest('section');
    expect(group).toHaveTextContent('notifications.groupSocial');
    const names = [...(group?.querySelectorAll('[role="switch"]') ?? [])].map(
      (toggle) => document.getElementById(toggle.getAttribute('aria-labelledby') ?? '')?.textContent
    );
    expect(names.indexOf('notifications.prefListInvitation')).toBe(
      names.indexOf('notifications.prefEventInvitation') + 1
    );
  });

  it('offers the date poll of a group right after its new nights', async () => {
    mockUsePush.mockReturnValue(pushState({ subscribed: false }));

    render(<NotificationsSection />);

    const poll = await screen.findByRole('switch', { name: 'notifications.prefGroupPoll' });
    const names = [...(poll.closest('section')?.querySelectorAll('[role="switch"]') ?? [])].map(
      (toggle) => document.getElementById(toggle.getAttribute('aria-labelledby') ?? '')?.textContent
    );
    expect(names.indexOf('notifications.prefGroupPoll')).toBe(
      names.indexOf('notifications.prefGroupNight') + 1
    );
  });

  it('offers the streaming arrival of a listed title right after the date poll of a group', async () => {
    mockUsePush.mockReturnValue(pushState({ subscribed: false }));

    render(<NotificationsSection />);

    const arrival = await screen.findByRole('switch', {
      name: 'notifications.prefStreamingArrival',
    });
    const names = [...(arrival.closest('section')?.querySelectorAll('[role="switch"]') ?? [])].map(
      (toggle) => document.getElementById(toggle.getAttribute('aria-labelledby') ?? '')?.textContent
    );
    expect(names.indexOf('notifications.prefStreamingArrival')).toBe(
      names.indexOf('notifications.prefGroupPoll') + 1
    );
  });

  it('loads and renders the 21 preference toggles even when not subscribed to push', async () => {
    mockUsePush.mockReturnValue(pushState({ subscribed: false }));
    mockFetchPrefs.mockResolvedValue(allPrefs);

    render(<NotificationsSection />);

    await waitFor(() => expect(mockFetchPrefs).toHaveBeenCalledOnce());
    expect(
      await screen.findByRole('switch', { name: 'notifications.prefParticipantJoined' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('switch', { name: 'notifications.prefRatingReminder' })
    ).toBeInTheDocument();
    expect(screen.getAllByRole('switch')).toHaveLength(25);
  });

  it('shows the push error message', () => {
    mockUsePush.mockReturnValue(pushState({ error: 'boom' }));
    mockFetchPrefs.mockResolvedValue(allPrefs);

    render(<NotificationsSection />);

    expect(screen.getByRole('alert')).toHaveTextContent('boom');
  });

  it('disables the master toggle and shows a hint when permission is denied', () => {
    mockUsePush.mockReturnValue(pushState({ permission: 'denied' }));
    mockFetchPrefs.mockResolvedValue(allPrefs);

    render(<NotificationsSection />);

    expect(screen.getByText('notifications.permissionDenied')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'notifications.enableButton' })).toBeDisabled();
  });

  it('reflects movieadded as disabled by default in the fetched preferences', async () => {
    mockUsePush.mockReturnValue(pushState({ subscribed: false }));
    mockFetchPrefs.mockResolvedValue(allPrefs);

    render(<NotificationsSection />);

    const toggle = await screen.findByRole('switch', { name: 'notifications.prefMovieAdded' });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
  });

  it('shows a muted bell when push is off and a bell when subscribed', () => {
    mockUsePush.mockReturnValue(pushState({ subscribed: false }));
    mockFetchPrefs.mockResolvedValue(allPrefs);

    const { rerender } = render(<NotificationsSection />);
    expect(document.querySelector('.lucide-bell-off')).toBeTruthy();

    mockUsePush.mockReturnValue(pushState({ subscribed: true }));
    rerender(<NotificationsSection />);
    expect(document.querySelector('.lucide-bell-off')).toBeNull();
  });

  it('patches a preference when its toggle is clicked', async () => {
    mockUsePush.mockReturnValue(pushState({ subscribed: true }));
    mockFetchPrefs.mockResolvedValue(allPrefs);
    mockPatchPrefs.mockResolvedValue({
      preferences: allPrefs.preferences.map((p) =>
        p.type === 'participantjoined' ? { ...p, enabled: false } : p
      ),
    });

    render(<NotificationsSection />);

    const toggle = await screen.findByRole('switch', {
      name: 'notifications.prefParticipantJoined',
    });
    await userEvent.click(toggle);

    expect(mockPatchPrefs).toHaveBeenCalledWith([{ type: 'participantjoined', enabled: false }]);
  });

  it('gives each group a switch named by the group, on while one of its notifications is', async () => {
    mockUsePush.mockReturnValue(pushState({ subscribed: true }));

    render(<NotificationsSection />);

    const events = await screen.findByRole('switch', { name: 'notifications.groupEvents' });
    expect(events).toHaveAttribute('aria-checked', 'true');
    expect(events).toHaveAccessibleDescription('notifications.groupCount');
    expect(events.closest('section')).toHaveAccessibleName('notifications.groupEvents');
  });

  it('turns a whole group off in one request when one of its notifications is on', async () => {
    mockUsePush.mockReturnValue(pushState({ subscribed: true }));
    mockPatchPrefs.mockResolvedValue(allPrefs);
    const user = userEvent.setup();

    render(<NotificationsSection />);

    await user.click(await screen.findByRole('switch', { name: 'notifications.groupReminders' }));

    expect(mockPatchPrefs).toHaveBeenCalledTimes(1);
    expect(mockPatchPrefs).toHaveBeenCalledWith([
      { type: 'eventreminder1h', enabled: false },
      { type: 'eventreminder24h', enabled: false },
      { type: 'ratingreminder', enabled: false },
      { type: 'yearreview', enabled: false },
    ]);
  });

  it('turns a whole group back on when all of its notifications are off', async () => {
    mockUsePush.mockReturnValue(pushState({ subscribed: true }));
    const remindersOff = new Set([
      'eventreminder1h',
      'eventreminder24h',
      'ratingreminder',
      'yearreview',
    ]);
    mockFetchPrefs.mockResolvedValue({
      preferences: allPrefs.preferences.map((p) =>
        remindersOff.has(p.type) ? { ...p, enabled: false } : p
      ),
    });
    mockPatchPrefs.mockResolvedValue(allPrefs);
    const user = userEvent.setup();

    render(<NotificationsSection />);

    const reminders = await screen.findByRole('switch', { name: 'notifications.groupReminders' });
    expect(reminders).toHaveAttribute('aria-checked', 'false');
    await user.click(reminders);

    expect(mockPatchPrefs).toHaveBeenCalledWith([
      { type: 'eventreminder1h', enabled: true },
      { type: 'eventreminder24h', enabled: true },
      { type: 'ratingreminder', enabled: true },
      { type: 'yearreview', enabled: true },
    ]);
  });
});
