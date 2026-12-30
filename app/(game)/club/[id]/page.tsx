'use client';

import { Suspense } from 'react';
import { useParams } from 'next/navigation';
import { ClubProfileView } from '@/components/views/ClubProfileView';

function ClubProfileRouteContent() {
  const params = useParams<{ id?: string }>();
  const rawId = typeof params?.id === 'string' ? decodeURIComponent(params.id) : null;

  return <ClubProfileView clubId={rawId} />;
}

export default function ClubProfilePage() {
  return (
    <Suspense fallback={null}>
      <ClubProfileRouteContent />
    </Suspense>
  );
}
