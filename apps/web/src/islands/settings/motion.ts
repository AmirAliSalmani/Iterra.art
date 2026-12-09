export type MotionLevel = 'none' | 'calm' | 'full';
export const MOTION_KEY = 'iterra.motion';
const LEVELS: readonly MotionLevel[] = ['none', 'calm', 'full'];

function stored(): MotionLevel | null {
  try {
    const v = localStorage.getItem(MOTION_KEY);
    return LEVELS.includes(v as MotionLevel) ? (v as MotionLevel) : null;
  } catch {
    return null;
  }
}

/**
 * How much the site may move: `none` whenever the device asks for reduced
 * motion; otherwise the visitor's stored choice; otherwise `calm` on touch
 * devices and narrow screens (battery) and `full` on desktops.
 */
export function motionLevel(): MotionLevel {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return 'none';
  const choice = stored();
  if (choice) return choice;
  if (matchMedia('(pointer: coarse)').matches || innerWidth < 768) return 'calm';
  return 'full';
}

export function setMotion(level: MotionLevel): void {
  try {
    localStorage.setItem(MOTION_KEY, level);
  } catch {
    // Private mode or storage disabled: the choice lasts for this page only.
  }
}
