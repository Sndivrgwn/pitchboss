'use client';

import type { ReactNode } from 'react';
import { MotionConfig } from 'motion/react';
import { BROADCAST_EASE } from '@/lib/motion';

export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <MotionConfig
      reducedMotion="user"
      transition={{ duration: 0.18, ease: BROADCAST_EASE }}
    >
      {children}
    </MotionConfig>
  );
}
