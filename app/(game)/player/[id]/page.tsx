'use client';

import { Suspense } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { PlayerProfileView } from '@/components/views/PlayerProfileView';

function PlayerProfileRouteContent() {
  const params = useParams<{ id?: string }>();
  const searchParams = useSearchParams();
  const rawId = typeof params?.id === 'string' ? decodeURIComponent(params.id) : null;
  const rawMode = searchParams.get('mode');
  const initialMode: 'none' | 'renew' | 'buy' =
    rawMode === 'renew' || rawMode === 'buy' ? rawMode : 'none';

  return <PlayerProfileView playerId={rawId} initialMode={initialMode} />;
}

export default function PlayerProfilePage() {
  return (
    <Suspense fallback={null}>
      <PlayerProfileRouteContent />
    </Suspense>
  );
}
