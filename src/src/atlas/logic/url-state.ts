export type Route = { kind: 'home' } | { kind: 'region'; id: string } | { kind: 'place'; id: string };
export interface UrlState {
  route: Route;
  query?: string;
  category?: string;
  lang?: 'zh' | 'en';
}

export function parseHash(hash: string): UrlState {
  const home: UrlState = { route: { kind: 'home' } };
  try {
    // URLSearchParams accepts invalid UTF-8 escapes, so check the fragment before decoding it.
    decodeURIComponent(hash);
    const match = /^#\/(?:(p|r)\/([^/?#]+))?(?:\?([^#]*))?$/.exec(hash);
    if (!match) return home;
    const [, kind, encodedId, rawParams] = match;
    const id = encodedId === undefined ? undefined : decodeURIComponent(encodedId);
    if (id !== undefined && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) return home;
    const params = new URLSearchParams(rawParams);
    const lang = params.get('lang');
    if (lang !== null && lang !== 'zh' && lang !== 'en') return home;
    const query = params.get('q');
    const category = params.get('c');
    return {
      route: id === undefined ? home.route : { kind: kind === 'p' ? 'place' : 'region', id },
      ...(query !== null ? { query } : {}),
      ...(category !== null ? { category } : {}),
      ...(lang !== null ? { lang } : {}),
    };
  } catch {
    return home;
  }
}

export function toHash(s: UrlState): string {
  const route =
    s.route.kind === 'home' ? '' : `${s.route.kind === 'place' ? 'p' : 'r'}/${encodeURIComponent(s.route.id)}`;
  const params = new URLSearchParams();
  if (s.query !== undefined) params.set('q', s.query);
  if (s.category !== undefined) params.set('c', s.category);
  if (s.lang !== undefined) params.set('lang', s.lang);
  return `#/${route}${params.size ? '?' + params : ''}`;
}

export function shareUrl(base: string, s: UrlState): string {
  return base.split('#', 1)[0] + toHash(s);
}
