import { beforeEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { FONTS_ASSET_MOUNT, fontsExplorerRequest } from '../src/fonts-explorer';
import { siteFooter, siteNavigation } from '../src/site-shell';

const EXPLORER = '<!doctype html><html lang="en" data-nasinnia-explorer data-embed="verba" data-api-base="https://nasinnia.miwaniza.workers.dev/v1"><head><title>Bitmap font catalogue</title></head><body><main data-explorer-root><a href="?family=PC">PC</a></main></body></html>';
const CSP = "default-src 'none'; script-src 'self'; style-src 'self'";
let seen: URL; let seenMethod: string;
const stub = { fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
  const request = new Request(input, init); seen = new URL(request.url); seenMethod = request.method;
  return new Response(EXPLORER, { headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': CSP, 'cache-control': 'no-cache' } });
} };
const throwing = { fetch: async () => { throw new Error('nasinnia down'); } };
const failing = { fetch: async () => new Response('upstream error', { status: 502 }) };
beforeEach(() => { seen = new URL('about:blank'); seenMethod = ''; });

describe('fontsExplorerRequest', () => {
  it('sends /fonts to FONTS as /explorer?lang=uk&embed=verba and keeps the visitor query', async () => {
    const res = await fontsExplorerRequest(new Request('https://para.verbacorpus.org/fonts?font=cozette&q=%D0%B0'), stub);
    expect(res!.status).toBe(200);
    expect(seen.pathname).toBe('/explorer'); expect(seen.search).toBe('?font=cozette&q=%D0%B0&lang=uk&embed=verba');
    expect(res!.headers.get('content-security-policy')).toBe(CSP);
  });
  it('maps /fonts/ to uk and /en/fonts to en', async () => {
    await fontsExplorerRequest(new Request('https://para.verbacorpus.org/fonts/'), stub);
    expect(seen.search).toBe('?lang=uk&embed=verba');
    await fontsExplorerRequest(new Request('https://para.verbacorpus.org/en/fonts?coverage=full'), stub);
    expect(seen.search).toBe('?coverage=full&lang=en&embed=verba');
    await fontsExplorerRequest(new Request('https://para.verbacorpus.org/en/fonts/'), stub);
    expect(seen.searchParams.get('lang')).toBe('en');
  });
  it('visitor-supplied lang and embed cannot override the route', async () => {
    await fontsExplorerRequest(new Request('https://para.verbacorpus.org/fonts?lang=en&embed=x'), stub);
    expect(seen.searchParams.getAll('lang')).toEqual(['uk']); expect(seen.searchParams.getAll('embed')).toEqual(['verba']);
  });
  it('maps /fonts-explorer/main.js?v=abc to /explorer/main.js?v=abc and rejects traversal', async () => {
    expect(FONTS_ASSET_MOUNT).toBe('/fonts-explorer');
    await fontsExplorerRequest(new Request('https://para.verbacorpus.org/fonts-explorer/main.js?v=abc'), stub);
    expect(seen.pathname + seen.search).toBe('/explorer/main.js?v=abc');
    for (const path of ['/fonts-explorer/..%2Fx.js', '/fonts-explorer/index.html', '/fonts-explorer/', '/fonts-explorer/a/b.js'])
      expect((await fontsExplorerRequest(new Request(`https://para.verbacorpus.org${path}`), stub))!.status, path).toBe(404);
  });
  it('leaves /fonts/spectral.css, /font-index.json, other hosts, POST and a missing binding alone', async () => {
    for (const [u, s] of [['https://para.verbacorpus.org/fonts/spectral.css', stub], ['https://para.verbacorpus.org/font-index.json', stub], ['https://verbacorpus.org/fonts', stub], ['https://non.verbacorpus.org/fonts', stub], ['https://para.verbacorpus.org/fonts', undefined]] as const)
      expect(await fontsExplorerRequest(new Request(u), s), u).toBeNull();
    expect(await fontsExplorerRequest(new Request('https://para.verbacorpus.org/fonts', { method: 'POST' }), stub)).toBeNull();
  });
  it('answers 503 no-store when FONTS throws, with an empty body for HEAD', async () => {
    const res = await fontsExplorerRequest(new Request('https://para.verbacorpus.org/fonts'), throwing);
    expect(res!.status).toBe(503); expect(res!.headers.get('cache-control')).toBe('no-store');
    expect(await res!.text()).toContain('https://non.verbacorpus.org');
    const head = await fontsExplorerRequest(new Request('https://para.verbacorpus.org/fonts', { method: 'HEAD' }), throwing);
    expect(head!.status).toBe(503); expect(await head!.text()).toBe('');
  });
  it('HEAD is forwarded as HEAD', async () => {
    await fontsExplorerRequest(new Request('https://para.verbacorpus.org/fonts', { method: 'HEAD' }), stub);
    expect(seenMethod).toBe('HEAD');
  });
  it('local preview: a FONTS binding that throws or answers 5xx falls back to the UPA catalogue', async () => {
    expect(await fontsExplorerRequest(new Request('http://localhost:8791/fonts'), throwing, true)).toBeNull();
    expect(await fontsExplorerRequest(new Request('http://localhost:8791/fonts'), failing, true)).toBeNull();
    expect((await fontsExplorerRequest(new Request('http://localhost:8791/fonts'), stub, true))!.status).toBe(200);
  });
});

describe('worker route', () => {
  const assets = { fetch: async () => new Response('asset', { headers: { 'content-type': 'text/plain' } }) };
  it('worker: /en/fonts is wrapped once by the shell and keeps relative links and CSP nonce', async () => {
    const res = await worker.fetch(new Request('https://para.verbacorpus.org/en/fonts?font=cozette'), { FONTS: stub, ASSETS: assets } as any);
    expect(seen.search).toBe('?font=cozette&lang=en&embed=verba');
    const html = await res.text(); expect(html).toContain('data-verba-shell'); expect(html).toContain('data-verba-navigation');
    expect(html.match(/data-verba-shell/g)).toHaveLength(1);
    expect(html).toContain('href="?family=PC"'); expect(html.match(/<footer\b/g)).toHaveLength(1); expect(html).not.toContain('data-theme-toggle');
    expect(html).toContain('data-nasinnia-explorer'); expect(html).toContain('data-embed="verba"');
    expect(res.headers.get('content-security-policy')).toMatch(/script-src 'self' 'nonce-[0-9a-f]{32}'/);
  });
  it('worker: without FONTS the UPA catalogue still serves /fonts', async () => {
    let upaPath = '';
    const upa = { fetch: async (input: RequestInfo | URL, init?: RequestInit) => { upaPath = new URL(new Request(input, init).url).pathname; return new Response('<!doctype html><html><head></head><body><main>UPA fonts</main></body></html>', { headers: { 'content-type': 'text/html' } }); } };
    const res = await worker.fetch(new Request('https://para.verbacorpus.org/fonts?font=cozette'), { UPA: upa, ASSETS: assets } as any);
    expect(res.status).toBe(200); expect(upaPath).toBe('/fonts'); expect(await res.text()).toContain('UPA fonts');
  });
  it('worker: /fonts-explorer assets pass through without the shell', async () => {
    const js = { fetch: async (input: RequestInfo | URL, init?: RequestInit) => { seen = new URL(new Request(input, init).url); return new Response('export {};', { headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'public, max-age=31536000, immutable' } }); } };
    const res = await worker.fetch(new Request('https://para.verbacorpus.org/fonts-explorer/main.js?v=0123456789ab'), { FONTS: js, ASSETS: assets } as any);
    expect(seen.pathname + seen.search).toBe('/explorer/main.js?v=0123456789ab');
    expect(res.headers.get('cache-control')).toBe('public, max-age=31536000, immutable'); expect(await res.text()).toBe('export {};');
  });
  it('the shell navigation and footer carry no inline style attributes (explorer CSP is style-src self)', () => {
    expect(siteNavigation(new URL('https://para.verbacorpus.org/fonts'))).not.toMatch(/\sstyle=/);
    expect(siteFooter(new URL('https://para.verbacorpus.org/fonts'))).not.toMatch(/\sstyle=/);
  });
});
