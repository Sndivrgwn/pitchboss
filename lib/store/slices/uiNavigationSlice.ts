import type { StateCreator } from 'zustand';

import {
  getClubRoute,
  getPlayerRoute,
  getRouteForTab,
  navigateBack,
  navigateTo,
} from '@/lib/navigation/routes';

import type { GameState } from '../types';
import {
  saveStoredSettings,
  applyThemeToDom,
} from '../storeHelpers';

export type SlicePick = Pick<GameState, 'setActiveTab' | 'openPlayerProfile' | 'openClubProfile' | 'goBack' | 'setLanguage' | 'setCurrency' | 'setTheme'>;

export const createUiNavigationSlice: StateCreator<GameState, [], [], SlicePick> = (set, get) => ({
  setActiveTab: (tab) => {
    set({
      activeTab: tab,
      navHistory: [],
      inspectedPlayerInitialMode: 'none',
    });
    navigateTo(getRouteForTab(tab));
  },

  openPlayerProfile: (playerId, initialMode = 'none') => {
    const s = get();
    const nextHist = [
      ...s.navHistory.slice(-8),
      {
        tab: s.activeTab,
        playerId: s.inspectedPlayerId,
        clubId: s.inspectedClubId,
      },
    ];
    set({
      activeTab: 'player_profile',
      inspectedPlayerId: playerId,
      inspectedPlayerInitialMode: initialMode,
      navHistory: nextHist,
    });
    navigateTo(getPlayerRoute(playerId, initialMode));
  },

  openClubProfile: (clubId) => {
    const s = get();
    const nextHist = [
      ...s.navHistory.slice(-8),
      {
        tab: s.activeTab,
        playerId: s.inspectedPlayerId,
        clubId: s.inspectedClubId,
      },
    ];
    set({
      activeTab: 'club_profile',
      inspectedClubId: clubId,
      navHistory: nextHist,
    });
    navigateTo(getClubRoute(clubId));
  },

  goBack: () => {
    const s = get();
    if (s.navHistory.length > 0) {
      const prev = s.navHistory[s.navHistory.length - 1];
      set({
        activeTab: prev.tab,
        inspectedPlayerId: prev.playerId ?? null,
        inspectedClubId: prev.clubId ?? null,
        inspectedPlayerInitialMode: 'none',
        navHistory: s.navHistory.slice(0, -1),
      });
    } else {
      set({ activeTab: 'dashboard', inspectedPlayerId: null, inspectedClubId: null });
    }
    navigateBack('/dashboard');
  },

  setLanguage: (language) => {
    set({ language });
    const { currency, theme } = get();
    saveStoredSettings({ language, currency, theme });
  },

  setCurrency: (currency) => {
    set({ currency });
    const { language, theme } = get();
    saveStoredSettings({ language, currency, theme });
  },

  setTheme: (theme) => {
    applyThemeToDom(theme);
    set({ theme });
    const { language, currency } = get();
    saveStoredSettings({ language, currency, theme });
  },
});
