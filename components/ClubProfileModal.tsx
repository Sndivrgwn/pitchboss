'use client';

import { useEffect } from 'react';
import { useGameStore } from '@/lib/store/useGameStore';

interface ClubProfileModalProps {
  clubId: string | null;
  onClose: () => void;
}

/**
 * Compatibility bridge: redirects any club inspection directly to the full-page ClubProfileView.
 */
export function ClubProfileModal({ clubId, onClose }: ClubProfileModalProps) {
  const openClubProfile = useGameStore((s) => s.openClubProfile);

  useEffect(() => {
    if (!clubId) return;
    openClubProfile(clubId);
    onClose();
  }, [clubId, openClubProfile, onClose]);

  return null;
}
