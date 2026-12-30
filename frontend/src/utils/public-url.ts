const DEFAULT_PUBLIC_ORIGIN = 'https://scanms.io.vn';
const localHost = (hostname: string) => ['localhost', '127.0.0.1', '[::1]', '0.0.0.0'].includes(hostname.toLowerCase()) || hostname.endsWith('.localhost');

export function publicOrigin(configured?: string): string {
  try {
    const url = new URL(configured || DEFAULT_PUBLIC_ORIGIN);
    if (['https:', 'http:'].includes(url.protocol) && !localHost(url.hostname) && !url.username && !url.password) return url.origin;
  } catch { /* A missing/invalid deployment setting must not produce a local share URL. */ }
  if (import.meta.env.DEV && typeof window !== 'undefined' && localHost(window.location.hostname)) {
    return window.location.origin;
  }
  return DEFAULT_PUBLIC_ORIGIN;
}

export const PUBLIC_ORIGIN = publicOrigin(import.meta.env.VITE_PUBLIC_APP_URL);
export const publicWebsiteUrl = (path: string) => new URL(path, PUBLIC_ORIGIN).href;

export function localReferralPreview(shortCode: string): string | undefined {
  if (!import.meta.env.DEV || typeof window === 'undefined' || !localHost(window.location.hostname)) return;
  const url = new URL(`/r/${encodeURIComponent(shortCode)}`, window.location.origin);
  url.searchParams.set('via', 'qr');
  url.searchParams.set('preview', 'local');
  return url.href;
}

/** Keep legitimate external destinations; align local SCANMS links to the active origin in dev. */
export function publicShareUrl(value: string): string {
  try {
    const url = new URL(value, PUBLIC_ORIGIN);
    if (import.meta.env.DEV && typeof window !== 'undefined' && localHost(window.location.hostname)) {
      if (localHost(url.hostname) || url.hostname === 'scanms.io.vn' || url.hostname === 'scanms.vn') {
        return `${window.location.origin}${url.pathname}${url.search}${url.hash}`;
      }
    }
    if (localHost(url.hostname)) return publicWebsiteUrl(`${url.pathname}${url.search}${url.hash}`);
    return url.href;
  } catch { return value; }
}
