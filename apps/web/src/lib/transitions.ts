import type { TransitionDirectionalAnimations } from 'astro';

const ease = 'cubic-bezier(0.22, 1, 0.36, 1)';

/**
 * Main pages "zoom into each other": going forward, the old page grows and
 * fades as if we fly into it while the new one arrives from slightly smaller.
 * Going back reverses it. Slow and eased, never bouncy.
 */
export const zoomTransition: TransitionDirectionalAnimations = {
  forwards: {
    old: { name: 'iterra-zoom-out', duration: '0.45s', easing: ease, fillMode: 'both' },
    new: { name: 'iterra-zoom-in', duration: '0.55s', easing: ease, fillMode: 'both' },
  },
  backwards: {
    old: { name: 'iterra-zoom-in-rev', duration: '0.45s', easing: ease, fillMode: 'both' },
    new: { name: 'iterra-zoom-out-rev', duration: '0.55s', easing: ease, fillMode: 'both' },
  },
};
