import type { NavTab } from '@/lib/store/useGameStore';

export const LAST_ACTIVE_SAVE_KEY = 'pitchboss_last_active_save_id';

export const NAV_TAB_ROUTES: Record<NavTab, string> = {
  dashboard: '/dashboard',
  squad: '/squad',
  calendar: '/calendar',
  transfers: '/transfers',
  inbox: '/inbox',
  club: '/club',
  competitions: '/competitions',
  matchday: '/matchday',
  settings: '/settings',
  player_profile: '/dashboard',
  club_profile: '/dashboard',
};

export function getRouteForTab(tab: NavTab): string {
  return NAV_TAB_ROUTES[tab] ?? '/dashboard';
}

export function getPlayerRoute(
  playerId: string,
  initialMode: 'none' | 'renew' | 'buy' = 'none'
): string {
  const base = `/player/${encodeURIComponent(playerId)}`;
  if (initialMode !== 'none') {
    return `${base}?mode=${initialMode}`;
  }
  return base;
}

export function getClubRoute(clubId: string): string {
  return `/club/${encodeURIComponent(clubId)}`;
}

export function getTabFromPathname(pathname: string): NavTab | null {
  if (pathname === '/dashboard') return 'dashboard';
  if (pathname === '/squad') return 'squad';
  if (pathname === '/calendar') return 'calendar';
  if (pathname === '/transfers') return 'transfers';
  if (pathname === '/inbox') return 'inbox';
  if (pathname === '/club') return 'club';
  if (pathname === '/competitions') return 'competitions';
  if (pathname === '/matchday') return 'matchday';
  if (pathname === '/settings') return 'settings';
  if (pathname.startsWith('/player/')) return 'player_profile';
  if (pathname.startsWith('/club/')) return 'club_profile';
  return null;
}

export function getLastActiveSaveId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(LAST_ACTIVE_SAVE_KEY);
  } catch {
    return null;
  }
}

export function setLastActiveSaveId(saveId: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (saveId) {
      window.localStorage.setItem(LAST_ACTIVE_SAVE_KEY, saveId);
    } else {
      window.localStorage.removeItem(LAST_ACTIVE_SAVE_KEY);
    }
  } catch {
    // Ignore storage quota/privacy errors
  }
}

export interface RouteNavigator {
  push: (href: string) => void;
  replace: (href: string) => void;
  back: () => void;
}

let activeNavigator: RouteNavigator | null = null;

export function registerNavigator(nav: RouteNavigator | null): void {
  activeNavigator = nav;
}

export function navigateTo(href: string, options?: { replace?: boolean }): void {
  if (!activeNavigator) return;
  if (options?.replace) {
    activeNavigator.replace(href);
  } else {
    activeNavigator.push(href);
  }
}

export function navigateBack(fallbackHref = '/dashboard'): void {
  if (!activeNavigator) return;
  if (typeof window !== 'undefined' && window.history.length > 1) {
    activeNavigator.back();
  } else {
    activeNavigator.push(fallbackHref);
  }
}
