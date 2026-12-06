import { hostDirection } from './shared/site-addresses';

/** Where para mounts the explorer's ES modules and CSS (Nasinnia serves them at /explorer/). */
export const FONTS_ASSET_MOUNT = '/fonts-explorer';
const PAGE = /^\/(en\/)?fonts\/?$/;
const ASSET = /^\/fonts-explorer\/([A-Za-z0-9._-]+\.(?:js|css))$/;
const RESERVED = ['lang', 'embed'];

function unavailable(request: Request): Response {
  return new Response(request.method === 'HEAD' ? null : '<!doctype html><html lang="uk"><meta charset="utf-8"><title>Каталог шрифтів</title><h1>Каталог шрифтів тимчасово недоступний</h1><p><a href="https://non.verbacorpus.org/">До non.verba</a></p></html>',
    { status: 503, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}

/**
 * para.verbacorpus.org/fonts and /en/fonts are Nasinnia's explorer (`env.FONTS`), embedded in
 * Verba's shell. Without the binding the caller falls through to the UPA catalogue, which is
 * also the rollback path. In local preview a FONTS binding that throws or answers 5xx (Nasinnia
 * not running) falls back the same way; in production a throw answers 503.
 */
export async function fontsExplorerRequest(request: Request, service: Pick<Fetcher, 'fetch'> | undefined, local = false): Promise<Response | null> {
  if (!service || (request.method !== 'GET' && request.method !== 'HEAD')) return null;
  const url = new URL(request.url);
  if (!local && hostDirection(url.hostname) !== 'para') return null;
  const page = PAGE.exec(url.pathname);
  let upstream: URL;
  if (page) {
    upstream = new URL('https://fonts.internal/explorer');
    for (const [key, value] of url.searchParams) if (!RESERVED.includes(key)) upstream.searchParams.append(key, value);
    upstream.searchParams.append('lang', page[1] ? 'en' : 'uk');
    upstream.searchParams.append('embed', 'verba');
  } else if (url.pathname === FONTS_ASSET_MOUNT || url.pathname.startsWith(FONTS_ASSET_MOUNT + '/')) {
    const asset = ASSET.exec(url.pathname);
    if (!asset || asset[1].startsWith('.')) return new Response(request.method === 'HEAD' ? null : 'Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    upstream = new URL(`https://fonts.internal/explorer/${asset[1]}${url.search}`);
  } else return null;
  let response: Response;
  try { response = await service.fetch(new Request(upstream, { method: request.method, headers: request.headers })); }
  catch (error) {
    console.error('Nasinnia explorer unavailable', error);
    return local ? null : unavailable(request);
  }
  if (local && response.status >= 500) return null;
  return response;
}
