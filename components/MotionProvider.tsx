'use client';

import type { ReactNode } from 'react';
import { domAnimation, LazyMotion, MotionConfig } from 'motion/react';
import { BROADCAST_EASE } from '@/lib/motion';

export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig
        reducedMotion="user"
        transition={{ duration: 0.18, ease: BROADCAST_EASE }}
      >
        {children}
      </MotionConfig>
    </LazyMotion>
  );
}
