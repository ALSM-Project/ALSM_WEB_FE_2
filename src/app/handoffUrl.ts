/** Accept only a same-origin app path, never a URL or network-path reference. */
export function localDestination(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\/(?!\/)/.test(value) || /[\\\s]/.test(value)) return null;
  try {
    const base = 'https://portal.invalid';
    const url = new URL(value, base);
    const path = decodeURIComponent(url.pathname);
    if (url.origin !== base || path.startsWith('//') || /[\\\s\p{Cc}]/u.test(path)) return null;
    return url.pathname + url.search + url.hash;
  } catch {
    return null;
  }
}

export function staffDestination(value: unknown): string | null {
  const next = localDestination(value);
  if (!next || /^\/(?:auth(?:[/?#]|$)|login(?:[/?#]|$))/i.test(decodeURIComponent(next.split(/[?#]/, 1)[0]))) return null;
  const url = new URL(next, 'https://portal.invalid');
  if (['access_token', 'refresh_token'].some((key) =>
    url.searchParams.has(key) || new URLSearchParams(url.hash.slice(1)).has(key))) return null;
  return next;
}

export function staffLoginUrl(userOrigin: string, staffOrigin: string, destination: string): string {
  const login = new URL('/login', userOrigin);
  const callback = new URL('/auth/callback', staffOrigin);
  const next = staffDestination(destination);
  if (next) callback.searchParams.set('next', next);
  login.searchParams.set('returnTo', callback.href);
  return login.href;
}

/** A transition callback may supply one complete token pair. Remove it before session work. */
export function consumeHandoff() {
  const params = new URLSearchParams(window.location.hash.slice(1));
  const search = new URLSearchParams(window.location.search);
  const credentials = params.has('access_token') || params.has('refresh_token') ? params : search;
  const accessToken = credentials.get('access_token');
  const refreshToken = credentials.get('refresh_token');
  window.history.replaceState(window.history.state, '', '/auth/callback');
  return { accessToken, refreshToken, next: search.get('next') };
}
