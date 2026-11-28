export type Platform = 'macos' | 'windows' | 'linux';

/** The UI reads `data-platform` on <html> (docs/DESIGN-SYSTEM.md section 4); macOS is the v1 default. */
export function detectPlatform(nav: { userAgent: string }): Platform {
  if (/windows/i.test(nav.userAgent)) return 'windows';
  if (/linux|x11/i.test(nav.userAgent) && !/android/i.test(nav.userAgent)) return 'linux';
  return 'macos';
}

export const modifierGlyph = (platform: Platform): string => (platform === 'macos' ? '⌘' : 'Ctrl');
