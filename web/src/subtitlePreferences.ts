const COOKIE_PREFIX = "spanktube.subtitles.";
const MAX_AGE_SECONDS = 365 * 24 * 60 * 60;

function cookieName(preferenceKey: string): string {
  return `${COOKIE_PREFIX}${encodeURIComponent(preferenceKey)}`;
}

export function readSubtitlePreference(preferenceKey: string): string | null {
  if (!preferenceKey) return null;
  const prefix = `${cookieName(preferenceKey)}=`;
  for (const cookie of document.cookie.split("; ")) {
    if (!cookie.startsWith(prefix)) continue;
    try {
      return decodeURIComponent(cookie.slice(prefix.length));
    } catch {
      return null;
    }
  }
  return null;
}

export function writeSubtitlePreference(preferenceKey: string, trackId: string): void {
  if (!preferenceKey || !trackId) return;
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${cookieName(preferenceKey)}=${encodeURIComponent(trackId)}; Path=/; Max-Age=${MAX_AGE_SECONDS}; SameSite=Lax${secure}`;
}
