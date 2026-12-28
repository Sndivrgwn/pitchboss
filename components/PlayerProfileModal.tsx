'use client';

import { useEffect } from 'react';
import { useGameStore } from '@/lib/store/useGameStore';

interface PlayerProfileModalProps {
  playerId: string | null;
  initialMode?: 'none' | 'renew' | 'buy';
  onClose: () => void;
}

/**
 * Compatibility bridge: redirects any player inspection directly to the full-page PlayerProfileView.
 */
export function PlayerProfileModal({
  playerId,
  initialMode = 'none',
  onClose,
}: PlayerProfileModalProps) {
  const openPlayerProfile = useGameStore((s) => s.openPlayerProfile);

  useEffect(() => {
    if (!playerId) return;
    openPlayerProfile(playerId, initialMode);
    onClose();
  }, [playerId, initialMode, openPlayerProfile, onClose]);

  return null;
}
