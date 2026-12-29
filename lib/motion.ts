import type { Transition, Variants } from 'motion/react';

/**
 * Broadcast Minimalis & Tajam — signature motion tokens for PitchBoss.
 * Fast launch, crisp exponential deceleration, zero cartoony bounce.
 */
export const BROADCAST_EASE = [0.16, 1, 0.3, 1] as const;
export const BROADCAST_EXIT_EASE = [0.4, 0, 1, 1] as const;

export const VIEW_TRANSITION: Transition = {
  duration: 0.17,
  ease: BROADCAST_EASE,
};

export const TAB_INDICATOR_TRANSITION: Transition = {
  type: 'spring',
  stiffness: 520,
  damping: 38,
  mass: 0.7,
};

export const MODAL_BACKDROP_TRANSITION: Transition = {
  duration: 0.16,
  ease: 'easeOut',
};

export const MODAL_PANEL_TRANSITION: Transition = {
  duration: 0.2,
  ease: BROADCAST_EASE,
};

export const FORMATION_NODE_TRANSITION: Transition = {
  duration: 0.28,
  ease: BROADCAST_EASE,
};

export const TOAST_TRANSITION: Transition = {
  duration: 0.22,
  ease: BROADCAST_EASE,
};

export const modalBackdropVariants: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: MODAL_BACKDROP_TRANSITION },
  exit: { opacity: 0, transition: { duration: 0.14, ease: BROADCAST_EXIT_EASE } },
};

export const modalPanelVariants: Variants = {
  hidden: { opacity: 0, y: 12, scale: 0.985 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: MODAL_PANEL_TRANSITION,
  },
  exit: {
    opacity: 0,
    y: 8,
    scale: 0.99,
    transition: { duration: 0.13, ease: BROADCAST_EXIT_EASE },
  },
};

export const toastVariants: Variants = {
  hidden: { opacity: 0, x: 24, scale: 0.98 },
  visible: {
    opacity: 1,
    x: 0,
    scale: 1,
    transition: TOAST_TRANSITION,
  },
  exit: {
    opacity: 0,
    x: 20,
    scale: 0.98,
    transition: { duration: 0.14, ease: BROADCAST_EXIT_EASE },
  },
};
