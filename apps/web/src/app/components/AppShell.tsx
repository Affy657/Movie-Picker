import clsx from 'clsx';
import {
  Suspense,
  useRef,
  useState,
  type ComponentType,
  type MouseEvent,
  type ReactNode,
  type SVGProps,
} from 'react';
import { Bookmark, CalendarDays, Compass, LogIn, Plus, Users } from 'lucide-react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { useTranslation, type TranslationKey, type Translate } from '@/shared/i18n';
import { pluralizeCount } from '@/shared/i18n/pluralizeCount';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import { useMyGroups } from '@/features/events/hooks/useMyGroups';
import { useLetterboxdAutoSync } from '@/features/letterboxd/hooks/useLetterboxdAutoSync';
import { withReturnTo, ROUTES } from '@/app/routes';
import { returnToOf, safeReturnTo } from '@/shared/utils/returnTo';
import { routeIntentHandlers } from '@/app/routeChunks';
import { LANDING_ANCHORS } from '@/app/pages/landing/anchors';
import UserMenu from './UserMenu';
import GuestMenu from './GuestMenu';
import InboxBell from '@/features/notifications/components/InboxBell';
import Footer from './Footer';
import PageFallback from './PageFallback';
import HeaderSearch from './HeaderSearch';
import CommandPaletteProvider from './commandPalette/CommandPaletteProvider';
import PwaAutoUpdate from './PwaAutoUpdate';
import ConsentBanner from './ConsentBanner';
import InAppBrowserBanner from './InAppBrowserBanner';
import MovedOriginBanner from './MovedOriginBanner';
import LanguageSuggestion from './LanguageSuggestion';
import SignOutPendingNotice from './SignOutPendingNotice';
import SessionExpiredNotice from './SessionExpiredNotice';
import GuestReturnLinkSync from './GuestReturnLinkSync';
import AccountDeletedNotice from './AccountDeletedNotice';
import TopNoticeQueueProvider from './TopNoticeQueueProvider';
import { useLegacyMovieLinkRedirect } from './useLegacyMovieLinkRedirect';
import { useHeaderAutoHide } from './useHeaderAutoHide';
import DevQuickLoginButton from '@/app/components/DevQuickLoginButton';
import styles from './AppShell.module.css';
import Button, { buttonClass } from '@/shared/components/Button';
import { ErrorBoundary } from '@/shared/components/ErrorBoundary';
import { ICON_SIZE } from '@/shared/components/iconSize';
import CountBadge from '@/shared/components/CountBadge';
import { useIdlePrefetch } from '@/shared/hooks/useIdlePrefetch';
import { useMediaQuery } from '@/shared/hooks/useMediaQuery';
import CreateEventDialogProvider from '@/features/events/components/create-event/CreateEventDialogProvider';
import {
  loadCreateEventDialog,
  useOpenCreateEvent,
} from '@/features/events/components/create-event/createEventDialogContext';
import { posterFlightRunning } from '@/features/movies/utils/posterViewTransition';
import { usePageArrival } from '@/app/components/usePageArrival';
import { haptic } from '@/shared/utils/haptics';
import { pulseElement } from '@/shared/utils/motion';
import { BrandMark } from '@/shared/brand/BrandMark';
import { BrandWordmark } from '@/shared/brand/BrandWordmark';
import { usePopcornTap } from '@/shared/contexts/PopcornTapContext';

function navLinkClass({ isActive }: { isActive: boolean }): string {
  return clsx(styles.navLink, isActive && styles.navLinkActive);
}

type IconComponent = ComponentType<SVGProps<SVGSVGElement>>;

type NavItemDef = {
  to: string;
  end?: boolean;
  activeOn?: readonly string[];
  label: string;
  Icon: IconComponent;
  pending?: NavPending;
};

type NavPending = { count: number; label: string };

type NavItemSpec = Omit<NavItemDef, 'label' | 'pending'> & {
  labelKey: TranslationKey;
  mobileLabelKey?: TranslationKey;
};

const NAV_ITEMS: ReadonlyArray<NavItemSpec> = [
  {
    to: ROUTES.myEvents,
    labelKey: 'nav.myEvents',
    mobileLabelKey: 'nav.myEventsShort',
    Icon: CalendarDays,
  },
  {
    to: ROUTES.lists,
    activeOn: [ROUTES.watchlist],
    labelKey: 'nav.lists',
    mobileLabelKey: 'nav.listsShort',
    Icon: Bookmark,
  },
];

const GROUPS_NAV_ITEM: NavItemSpec = {
  to: ROUTES.groups,
  labelKey: 'nav.myGroups',
  mobileLabelKey: 'nav.myGroupsShort',
  Icon: Users,
};

const LANDING_NAV_ITEMS: ReadonlyArray<{ anchor: string; labelKey: TranslationKey }> = [
  { anchor: LANDING_ANCHORS.steps, labelKey: 'nav.landing.howItWorks' },
  { anchor: LANDING_ANCHORS.wheel, labelKey: 'nav.landing.wheel' },
  { anchor: LANDING_ANCHORS.features, labelKey: 'nav.landing.features' },
  { anchor: LANDING_ANCHORS.faq, labelKey: 'nav.landing.faq' },
];

function toNavItem(spec: NavItemSpec, label: string): NavItemDef {
  return { to: spec.to, end: spec.end, activeOn: spec.activeOn, label, Icon: spec.Icon };
}

function isUnder(pathname: string, path: string): boolean {
  return pathname === path || pathname.startsWith(`${path}/`);
}

function NavItemLink({
  to,
  end,
  activeOn,
  className,
  onClick,
  children,
}: Readonly<{
  to: string;
  end?: boolean;
  activeOn?: readonly string[];
  className: (state: { isActive: boolean }) => string;
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
  children: ReactNode;
}>) {
  const { pathname } = useLocation();
  if (activeOn?.some((path) => isUnder(pathname, path))) {
    return (
      <Link
        to={to}
        aria-current="page"
        className={className({ isActive: true })}
        onClick={onClick}
        {...routeIntentHandlers(to)}
      >
        {children}
      </Link>
    );
  }
  return (
    <NavLink to={to} end={end} className={className} onClick={onClick} {...routeIntentHandlers(to)}>
      {children}
    </NavLink>
  );
}

function greetTabChange(event: MouseEvent<HTMLAnchorElement>) {
  if (event.currentTarget.getAttribute('aria-current') === 'page') return;
  pulseElement(event.currentTarget.querySelector('svg'), 1.2);
  haptic('select');
}

function PendingBadge({ pending }: Readonly<{ pending: NavPending | undefined }>) {
  if (!pending || pending.count === 0) return null;
  return <CountBadge value={pending.count} size="sm" aria-hidden className={styles.navBadge} />;
}

function PendingText({ pending }: Readonly<{ pending: NavPending | undefined }>) {
  if (!pending || pending.count === 0) return null;
  return (
    <span className="visually-hidden">
      {', '}
      {pending.label}
    </span>
  );
}

function DesktopNavItem({ to, end, activeOn, label, pending }: Readonly<Omit<NavItemDef, 'Icon'>>) {
  return (
    <NavItemLink to={to} end={end} activeOn={activeOn} className={navLinkClass}>
      {label}
      <PendingBadge pending={pending} />
      <PendingText pending={pending} />
    </NavItemLink>
  );
}

function LandingNavItem({ anchor, label }: Readonly<{ anchor: string; label: string }>) {
  return (
    <a href={`#${anchor}`} className={styles.navLink}>
      {label}
    </a>
  );
}

function HeaderBrand({ label }: Readonly<{ label: string }>) {
  const [clapping, setClapping] = useState(false);
  const tapPopcorn = usePopcornTap();
  return (
    <Link
      to={ROUTES.home}
      className={styles.brand}
      aria-label={label}
      onClick={(event) => {
        if (tapPopcorn()) event.preventDefault();
      }}
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') setClapping(true);
      }}
    >
      <BrandMark
        animation={clapping ? 'once' : undefined}
        onAnimationEnd={() => setClapping(false)}
        className={styles.brandLogo}
      />
      <BrandWordmark className={styles.brandName} />
    </Link>
  );
}

function MobileNavItem({ to, end, activeOn, label, Icon, pending }: Readonly<NavItemDef>) {
  return (
    <NavItemLink
      to={to}
      end={end}
      activeOn={activeOn}
      className={navLinkClass}
      onClick={greetTabChange}
    >
      <span className={styles.navIconWrap}>
        <Icon className={styles.navIcon} aria-hidden="true" focusable="false" />
        <PendingBadge pending={pending} />
      </span>
      <span className={styles.navMobileLabel}>{label}</span>
      <PendingText pending={pending} />
    </NavItemLink>
  );
}

function preloadCreateEventDialog() {
  void loadCreateEventDialog();
}

const COMPACT_HEADER_QUERY = '(max-width: 63.9375rem)';
const CREATE_EVENT_DIALOG_CHUNKS = [loadCreateEventDialog];

function CreateEventDialogIdlePrefetch() {
  useIdlePrefetch(CREATE_EVENT_DIALOG_CHUNKS);
  return null;
}

function CreateEventHeaderButton() {
  const { t } = useTranslation();
  const compact = useMediaQuery(COMPACT_HEADER_QUERY);
  const openCreateEvent = useOpenCreateEvent();
  return (
    <Button
      variant="primary"
      size="sm"
      className={styles.createButton}
      onClick={() => openCreateEvent()}
      onPointerEnter={preloadCreateEventDialog}
      onFocus={preloadCreateEventDialog}
    >
      <Plus size={ICON_SIZE.sm} aria-hidden />
      {compact ? t('nav.createEventShort') : t('nav.createEvent')}
    </Button>
  );
}

function MobileCreateItem({ signedIn, label }: Readonly<{ signedIn: boolean; label: string }>) {
  const openCreateEvent = useOpenCreateEvent();
  const content = (
    <>
      <Plus className={styles.navIcon} aria-hidden="true" focusable="false" />
      <span className={styles.navMobileLabel}>{label}</span>
    </>
  );
  if (!signedIn) {
    return (
      <Link to={ROUTES.createEvent} className={clsx(styles.navLink, styles.navCreate)}>
        {content}
      </Link>
    );
  }
  return (
    <button
      type="button"
      className={clsx(styles.navLink, styles.navCreate)}
      onClick={() => openCreateEvent()}
      onPointerEnter={preloadCreateEventDialog}
    >
      {content}
    </button>
  );
}

function HeaderNavActions({
  isLoading,
  isAuthenticated,
  isOnAuthRoute,
  user,
  guest,
  returnTo,
  t,
}: Readonly<{
  isLoading: boolean;
  isAuthenticated: boolean;
  isOnAuthRoute: boolean;
  user: ReturnType<typeof useAuth>['user'];
  guest: ReturnType<typeof useAuth>['guest'];
  returnTo: string;
  t: Translate;
}>) {
  if (isLoading || (!isAuthenticated && isOnAuthRoute)) {
    return <div className={styles.navActions} />;
  }

  if (user) {
    return (
      <div className={styles.navActions}>
        <CreateEventHeaderButton />
        <InboxBell />
        <UserMenu user={user} />
      </div>
    );
  }

  if (guest && !isOnAuthRoute) {
    return (
      <div className={styles.navActions}>
        <GuestMenu guest={guest} />
      </div>
    );
  }

  return (
    <div className={styles.navActions}>
      {import.meta.env.DEV ? <DevQuickLoginButton returnTo={returnTo} /> : null}
      <Link
        to={withReturnTo(ROUTES.login, returnTo)}
        className={buttonClass({ size: 'sm', className: styles.guestLogin })}
        {...routeIntentHandlers(ROUTES.login)}
      >
        {t('home.ctaLogin')}
      </Link>
      <Link
        to={withReturnTo(ROUTES.register, returnTo)}
        className={buttonClass({
          variant: 'primary',
          size: 'sm',
          className: styles.guestRegister,
        })}
        {...routeIntentHandlers(ROUTES.register)}
      >
        {t('home.ctaRegister')}
      </Link>
    </div>
  );
}

export default function AppShell() {
  const { t } = useTranslation();
  const { user, guest, isLoading } = useAuth();
  const location = useLocation();
  const contentRef = usePageArrival<HTMLDivElement>(posterFlightRunning);
  const headerRef = useRef<HTMLElement>(null);
  const headerHidden = useHeaderAutoHide(headerRef);
  useLetterboxdAutoSync();
  useLegacyMovieLinkRedirect();

  const isAuthenticated = !!user;
  const pendingInvitations = useMyGroups(isAuthenticated).data?.invitations.length ?? 0;
  const isLandingRoute = location.pathname === ROUTES.howItWorks && !isAuthenticated;
  const isFocusRoute = location.pathname === ROUTES.welcome;
  const isOnAuthRoute = (
    [ROUTES.login, ROUTES.register, ROUTES.forgotPassword, ROUTES.resetPassword] as string[]
  ).includes(location.pathname);
  const returnTo = isOnAuthRoute
    ? safeReturnTo(new URLSearchParams(location.search).get('returnTo'))
    : returnToOf(location);

  const exploreItem: NavItemDef = {
    to: ROUTES.home,
    end: true,
    label: t('nav.explore'),
    Icon: Compass,
  };

  const groupsPending: NavPending = {
    count: pendingInvitations,
    label: pluralizeCount(
      pendingInvitations,
      'groups.pendingInvitationsOne',
      'groups.pendingInvitations',
      t
    ),
  };
  const navSpecs = isAuthenticated ? [...NAV_ITEMS, GROUPS_NAV_ITEM] : NAV_ITEMS;
  const withPending = (item: NavItemDef): NavItemDef =>
    item.to === GROUPS_NAV_ITEM.to ? { ...item, pending: groupsPending } : item;

  const items: NavItemDef[] = navSpecs.map((spec) =>
    withPending(toNavItem(spec, t(spec.labelKey)))
  );

  const compactItems: NavItemDef[] = navSpecs.map((spec) =>
    withPending(toNavItem(spec, t(spec.mobileLabelKey ?? spec.labelKey)))
  );

  const signInItem: NavItemDef = {
    to: withReturnTo(ROUTES.login, returnTo),
    label: t('nav.signInShort'),
    Icon: LogIn,
  };

  const mobileItemsBeforeCreate = [exploreItem, ...compactItems.slice(0, 1)];
  const mobileItemsAfterCreate = isAuthenticated
    ? compactItems.slice(1)
    : [...compactItems.slice(1), signInItem];

  const desktopItems: NavItemDef[] = [exploreItem, ...(isAuthenticated ? items : compactItems)];

  return (
    <CreateEventDialogProvider>
      <CommandPaletteProvider>
        <TopNoticeQueueProvider>
          <div
            className={styles.root}
            data-header-hidden={headerHidden || undefined}
            data-focus={isFocusRoute || undefined}
          >
            <a href="#main-content" className={styles.skipLink}>
              {t('nav.skipToMain')}
            </a>
            <header ref={headerRef} className={styles.header} data-app-header>
              <div className={styles.headerInner}>
                <HeaderBrand label={t('nav.brandLabel')} />
                {isFocusRoute ? null : (
                  <>
                    <nav
                      className={clsx(styles.navDesktop, isLandingRoute && styles.navLanding)}
                      aria-label={t('nav.navLabel')}
                    >
                      {isLandingRoute
                        ? LANDING_NAV_ITEMS.map((item) => (
                            <LandingNavItem
                              key={item.anchor}
                              anchor={item.anchor}
                              label={t(item.labelKey)}
                            />
                          ))
                        : desktopItems.map((item) => <DesktopNavItem key={item.to} {...item} />)}
                    </nav>
                    {isLandingRoute ? null : <HeaderSearch />}
                    <HeaderNavActions
                      isLoading={isLoading}
                      isAuthenticated={isAuthenticated}
                      isOnAuthRoute={isOnAuthRoute}
                      user={user}
                      guest={guest}
                      returnTo={returnTo}
                      t={t}
                    />
                  </>
                )}
              </div>
            </header>
            <div ref={contentRef} className={styles.content}>
              <ErrorBoundary key={location.pathname}>
                <Suspense fallback={<PageFallback />}>
                  <Outlet />
                </Suspense>
              </ErrorBoundary>
            </div>
            {isFocusRoute ? null : <Footer clearMobileNav={!isLandingRoute} />}
            {isLandingRoute || isFocusRoute ? null : (
              <nav className={styles.navMobile} aria-label={t('nav.navLabel')}>
                {mobileItemsBeforeCreate.map((item) => (
                  <MobileNavItem key={item.to} {...item} />
                ))}
                <MobileCreateItem signedIn={isAuthenticated} label={t('nav.createEventShort')} />
                {mobileItemsAfterCreate.map((item) => (
                  <MobileNavItem key={item.to} {...item} />
                ))}
              </nav>
            )}
            <PwaAutoUpdate />
            <ConsentBanner />
            <InAppBrowserBanner
              guest={!!guest}
              suppressed={
                isLoading ||
                (!user && !guest && location.pathname.startsWith(ROUTES.eventDetail('')))
              }
            />
            <MovedOriginBanner />
            <LanguageSuggestion />
            <SignOutPendingNotice />
            <SessionExpiredNotice />
            <GuestReturnLinkSync />
            <AccountDeletedNotice />
            {user ? <CreateEventDialogIdlePrefetch /> : null}
          </div>
        </TopNoticeQueueProvider>
      </CommandPaletteProvider>
    </CreateEventDialogProvider>
  );
}
