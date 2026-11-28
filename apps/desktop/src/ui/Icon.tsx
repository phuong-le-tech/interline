import type { ReactNode } from 'react';

// Inline SVG set from design/interline-desktop.html (24 viewBox, stroke drawn). lucide-react is not a dependency.
const PATHS = {
  notes: <><path d="M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z"/><path d="M9 8h6M9 12h6M9 16h4"/></>,
  ask: <><path d="M20 11a8 8 0 0 1-8 8H5l-3 3V11a9 9 0 0 1 18 0Z"/><path d="M7 9h8M7 13h5"/></>,
  settings: <><path d="m9 3-.7 2.3-2.1 1.2-2.3-.5-2 3.5 1.6 1.8v2.4L2 15.5l2 3.5 2.3-.5 2.1 1.2L9 22h4l.7-2.3 2.1-1.2 2.3.5 2-3.5-1.6-1.8v-2.4l1.6-1.8-2-3.5-2.3.5-2.1-1.2L13 3Z" transform="translate(1 -1) scale(.95)"/><circle cx="12" cy="12" r="3"/></>,
  lock: <><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4M12 14v3"/></>,
  mic: <><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11v1a7 7 0 0 0 14 0v-1M12 19v3M8 22h8"/></>,
  search: <><circle cx="10" cy="10" r="6.5"/><path d="m15 15 5 5"/></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 11h18M7 15h3"/></>,
  expand: <><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/></>,
  pause: <><path d="M9 5v14M15 5v14"/></>,
  play: <><path d="m8 5 11 7-11 7Z"/></>,
  close: <><path d="m6 6 12 12M6 18 18 6"/></>,
  arrow: <><path d="M5 12h14m-6-6 6 6-6 6"/></>,
  up: <><path d="M12 19V5m-6 6 6-6 6 6"/></>,
  transcript: <><path d="M4 5h16M4 10h10M4 15h16M4 20h10"/></>,
  check: <><path d="m5 12 4 4L19 6"/></>,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

/** Decorative by default (the control that holds it carries the accessible name). */
export function Icon({ name }: { name: IconName }) {
  return <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">{PATHS[name]}</svg>;
}
