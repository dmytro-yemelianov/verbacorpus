import { searchProverbs, randomProverb, queryProverbs, type Proverb } from "./shared/corpus";
import { mapMatches, type Match } from "./shared/semantic";
import { negotiate, serialize, type Format, type Rec } from "./shared/serialize";
import openapiDoc from "./openapi.json";
import { buildProverbPage, dailyIndex } from "./shared/meta";
import { renderCard } from "./card/render";
import { parseRecipe, isCardSize, CARD_SHADERS, CARD_DITHERS, CardRequestError, DEFAULT_FONT, type Recipe } from "./card/recipe";
import { pickFrame } from "./card/ornament";
import { cachedEmbroideryCssResponse } from "./embroidery-css";
import { parseLang, t, hreflangLinks, DEFAULT_LANG } from "./shared/i18n";
import { fromShort } from "./shared/shortlink";
import { directionRoute } from "./shared/directions";
import { upaRequest } from "./upa";
import { loadCorpus } from "./corpus-data";
import { withSiteShell } from './site-shell';
import { fontsExplorerRequest } from './fonts-explorer';
import { receiveDiagnostics } from './diagnostics';
import { canonicalAddress, hostDirection, isVerbaHost, publicHref } from './shared/site-addresses';
import { initBot, formatProverbHtml, draftNews, sendCardWithFallback } from "./telegram";
import { crosspostProverbToInstagram } from "./instagram";
import { webhookCallback, InlineKeyboard } from "grammy";
import uk from "../public/i18n/uk.json";
import en from "../public/i18n/en.json";
import de from "../public/i18n/de.json";
import fr from "../public/i18n/fr.json";
import es from "../public/i18n/es.json";
import pl from "../public/i18n/pl.json";
import it from "../public/i18n/it.json";
import pt from "../public/i18n/pt.json";
import ja from "../public/i18n/ja.json";
import zh from "../public/i18n/zh.json";

const CATALOGS: Record<string, Record<string, string>> = { uk, en, de, fr, es, pl, it, pt, ja, zh };
function catalogFor(lang: string) { return CATALOGS[lang] ?? CATALOGS[DEFAULT_LANG]; }

interface Env {
  DIAGNOSTICS_LIMITER: Cloudflare.Env['DIAGNOSTICS_LIMITER'];
  VERBA_LOCAL_PREVIEW?: string;
  UPA?: Cloudflare.Env['UPA'];
  FONTS?: Fetcher;
  ASSETS: { fetch: (req: Request | string) => Promise<Response> };
  AI: { run: (model: string, inputs: { text: string[] }) => Promise<{ data: number[][] }> };
  VECTORIZE: {
    query: (vector: number[], opts: { topK: number }) => Promise<{ matches: Match[] }>;
    getByIds: (ids: string[]) => Promise<Array<{ id: string; values: number[] }>>;
  };
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHANNEL_ID?: string;
  TELEGRAM_WEBHOOK_SECRET?: string;
  NEWS_KV: KVNamespace;
  VERBA_API_BASE?: string;
  INSTAGRAM_ACCOUNT_ID?: string;
  INSTAGRAM_ACCESS_TOKEN?: string;
}

const SEMANTIC_MIN_SCORE = 0.4;
const CORS = { "access-control-allow-origin": "*" };

const load = loadCorpus;

const J = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", ...CORS } });

const finiteOrUndef = (n: number): number | undefined => (Number.isFinite(n) ? n : undefined);
const integerParam = (params: URLSearchParams, name: string): number | undefined => {
  const value = params.get(name);
  if (value === null || value.trim() === "") return undefined;
  const number = finiteOrUndef(Number(value));
  return number === undefined ? undefined : Math.trunc(number);
};

/** Render a record set in the negotiated format with the right headers. */
function respond(
  fmt: Format, records: Rec[],
  o: { single?: boolean; total?: number; limit?: number; offset?: number; withExplanation?: boolean; name?: string },
): Response {
  const { body, contentType, filename } = serialize(records, fmt, o);
  const headers: Record<string, string> = { "content-type": contentType, ...CORS };
  if (!o.single && o.total !== undefined) headers["x-total-count"] = String(o.total);
  if (filename) headers["content-disposition"] = `attachment; filename="${filename}"`;
  return new Response(body, { headers });
}

function translateHtml(res: Response, lang: string, rest: string, host: string): Response {
  const cat = catalogFor(lang);
  const inject =
    `<script>window.__LANG__=${JSON.stringify(lang)}</script>\n` +
    hreflangLinks(rest, host) + `\n` +
    `<link rel="canonical" href="https://${host}${lang === DEFAULT_LANG ? "" : "/" + lang}${rest === "/" ? "/" : rest}" />\n` +
    `<meta property="og:locale" content="${lang}" />`;
  return new HTMLRewriter()
    .on("html", { element(el) { el.setAttribute("lang", lang); } })
    .on("[data-i18n]", { element(el) { const k = el.getAttribute("data-i18n"); if (k) el.setInnerContent(t(cat, k), { html: false }); } })
    .on("[data-i18n-html]", { element(el) { const k = el.getAttribute("data-i18n-html"); if (k) el.setInnerContent(t(cat, k), { html: true }); } })
    .on("[data-i18n-attr]", { element(el) {
        const spec = el.getAttribute("data-i18n-attr") || "";
        const [attr, key] = spec.split(":");
        if (attr && key) el.setAttribute(attr, t(cat, key));
      } })
    .on("head", { element(el) { el.append(inject, { html: true }); } })
    .transform(res);
}

const application = {
  async fetch(request: Request, env: Env, _ctx?: ExecutionContext): Promise<Response> {
    try {
      const url = new URL(request.url);
      const fonts = await fontsExplorerRequest(request, env.FONTS, env.VERBA_LOCAL_PREVIEW === '1');
      if (fonts) return fonts;
      const upa = await upaRequest(request, env.UPA, env.VERBA_LOCAL_PREVIEW === '1');
      if (upa) return upa;
      if (url.pathname === '/embroidery.css' && (request.method === 'GET' || request.method === 'HEAD')) return cachedEmbroideryCssResponse(request, env.UPA, _ctx);
      const { lang, rest } = parseLang(url.pathname);
      // /uk or /uk/... → 301 canonical (unprefixed)
      if (/^\/uk(\/|$)/.test(url.pathname)) {
        return Response.redirect(new URL(rest + url.search, url).href, 301);
      }
      const direction = directionRoute(url, lang, rest, request.method);
      if (direction) {
        if ("redirect" in direction) return Response.redirect(new URL(direction.redirect, url).href, 307);
        const asset = new URL(direction.asset, url);
        const response = await env.ASSETS.fetch(new Request(asset, request));
        return direction.translateProverbs && lang !== DEFAULT_LANG && response.ok
          ? translateHtml(response, lang, hostDirection(url.hostname) === 'pro' ? '/' : '/pro/', url.host)
          : response;
      }
      const raw0 = url.pathname;
      // short-link route: /s/<n> → 301 /p/p000NNN
      const sMatch = rest.match(/^\/s\/(.+)$/);
      if (sMatch) {
        const { meta } = await load(env);
        const id = fromShort(sMatch[1], meta.count);
        if (!id) return new Response("Not found", { status: 404 });
        return Response.redirect(new URL(publicHref(`/p/${id}`, url, env.VERBA_LOCAL_PREVIEW === '1'), url).href, 301);
      }
      // social-card routes (need the corpus) — match on rest for /p/, raw0 for /card/
      if (rest.startsWith("/p/") || raw0.startsWith("/card/")) {
        const { proverbs, byId, meta } = await load(env);
        const host = url.host;
        const HTML = (body: string, status = 200) =>
          new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "access-control-allow-origin": "*" } });

        const pm = rest.match(/^\/p\/(.+)$/);
        if (pm) {
          const p = byId.get(decodeURIComponent(pm[1]));
          const cat = catalogFor(lang);
          if (!p) return HTML(`<!DOCTYPE html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Не знайдено — verba</title><link rel="stylesheet" href="/styles.css"></head><body><main class="wrap" style="padding-block:4rem;"><p class="empty">Прислів'я не знайдено. <a href="/">На головну</a></p></main></body></html>`, 404);
          const srcCites = (p.sources as string[]).map((k: string) => {
            const s = (meta.sources as Array<{ key: string; citation?: string; author?: string; title?: string; year?: string }>).find((x) => x.key === k);
            return s ? (s.citation || (s.author ? s.author + ". " : "") + (s.title || k) + (s.year ? " (" + s.year + ")" : "")) : k;
          });
          return HTML(buildProverbPage(p, host, cat, lang, srcCites));
        }
        const qp = url.searchParams;
        // Recipe cards: /card/render.{png,gif,webp,json}?text&frame&font&size&lang (the gateway's
        // /v1/cards proxies here).
        const rm = raw0.match(/^\/card\/render\.(png|gif|webp|json)$/);
        if (rm) {
          let recipe: Recipe;
          try {
            recipe = parseRecipe(qp, { seedKey: qp.get("text")?.trim() ?? "" });
          } catch (e) {
            if (e instanceof CardRequestError) return J({ error: { code: e.code, message: e.message } }, e.status);
            throw e;
          }
          return renderCard(recipe, env, host, {
            format: rm[1] as "png" | "gif" | "webp" | "json",
            minimal: qp.get("minimal") === "1",
            nochrome: qp.get("nochrome") === "1",
            explicit: { font: qp.has("font"), frame: qp.has("frame") },
          });
        }
        // Legacy proverb cards: /card/<id>.{png,gif,webp} and /card/daily.{png,gif,webp} with
        // format/lang/minimal/nochrome, rendered through the same recipe pipeline.
        const lm = raw0.match(/^\/card\/(.+)\.(png|gif|webp)$/);
        if (lm) {
          const key = decodeURIComponent(lm[1]);
          let p: Proverb | undefined;
          if (key === "daily") {
            const pool = proverbs.filter((p) => { const t = p.text.trim(); return /^[А-ЯІЇЄҐ]/.test(t) && t.length >= 18 && t.length <= 90 && t.split(/\s+/).length >= 4; });
            p = pool[dailyIndex(new Date().toISOString().slice(0, 10), pool.length)] ?? proverbs[0];
          } else {
            p = byId.get(key);
          }
          if (!p) return new Response("not found", { status: 404, headers: { "access-control-allow-origin": "*" } });
          const format = qp.get("format") || "fb";
          const text = `pro:${p.id}`;
          const shaderParam = qp.get("shader")?.trim();
          const ditherParam = qp.get("dither")?.trim();
          const recipe: Recipe = {
            text,
            frame: pickFrame(text),
            font: DEFAULT_FONT,
            size: isCardSize(format) ? format : "fb",
            lang: qp.get("lang") === "en" ? "en" : "uk",
            ...(shaderParam && (CARD_SHADERS as readonly string[]).includes(shaderParam) ? { shader: shaderParam as Recipe["shader"] } : {}),
            ...(ditherParam && (CARD_DITHERS as readonly string[]).includes(ditherParam) ? { dither: ditherParam as Recipe["dither"] } : {}),
          };
          return renderCard(recipe, env, host, {
            format: lm[2] as "png" | "gif" | "webp",
            minimal: qp.get("minimal") === "1",
            nochrome: qp.get("nochrome") === "1",
            explicit: { font: false, frame: false },
            maxAge: key === "daily" ? 86400 : 31536000,
          });
        }
        return new Response("not found", { status: 404, headers: { "access-control-allow-origin": "*" } });
      }
      if (rest === "/blog/latest.json") {
        let assetRes = await env.ASSETS.fetch(new Request(`https://${url.host}${lang === "uk" ? "" : "/" + lang}/blog/latest.json`, request));
        if (!assetRes.ok && lang !== "uk") {
          if (lang !== "en") {
            assetRes = await env.ASSETS.fetch(new Request(`https://${url.host}/en/blog/latest.json`, request));
          }
          if (!assetRes.ok) {
            assetRes = await env.ASSETS.fetch(new Request(`https://${url.host}/blog/latest.json`, request));
          }
        }
        return assetRes;
      }

      // Static assets + API bypass the translation layer (rest has no lang prefix for them)
      const htmlPage = rest === "/" || rest === "/about" || rest === "/about.html" || rest === "/api.html" || rest === "/blog" || rest.startsWith("/blog/");
      if (!rest.startsWith("/api/") && !htmlPage) {
        const assetReq = rest === url.pathname ? request : new Request(`https://${url.host}${rest}${url.search}`, request);
        return env.ASSETS.fetch(assetReq);
      }
      if (htmlPage) {
        let assetPath = rest;
        if (rest === "/") {
          assetPath = "/index.html";
        } else if (rest === "/about") {
          assetPath = "/about.html";
        } else if (rest === "/blog") {
          assetPath = "/blog/index.html";
        } else if (rest.startsWith("/blog/") && !rest.endsWith(".html")) {
          assetPath = `${rest}.html`;
        }

        let assetRes: Response;
        if (lang !== DEFAULT_LANG) {
          // Attempt to load the language-specific static asset
          assetRes = await env.ASSETS.fetch(new Request(`https://${url.host}/${lang}${assetPath}`));
          if (!assetRes.ok) {
            // Fall back to English static asset if available
            if (lang !== "en") {
              assetRes = await env.ASSETS.fetch(new Request(`https://${url.host}/en${assetPath}`));
            }
            // Fall back to default (Ukrainian) static asset
            if (!assetRes.ok) {
              assetRes = await env.ASSETS.fetch(new Request(`https://${url.host}${assetPath}`));
            }
          }
        } else {
          // Default (Ukrainian) static asset
          assetRes = await env.ASSETS.fetch(new Request(`https://${url.host}${assetPath}`));
        }

        if (lang === DEFAULT_LANG && assetRes.ok) return assetRes;
        return translateHtml(assetRes, lang, rest, url.host);
      }
      // strip optional /v1 -> reuse canonical handlers; aliases keep working
      const raw = rest;
      const path = raw.startsWith("/api/v1/") ? "/api/" + raw.slice("/api/v1/".length) : (raw === "/api/v1" ? "/api" : raw);
      const qp = url.searchParams;

      if (path === "/api/telegram-webhook") {
        if (!env.TELEGRAM_BOT_TOKEN) {
          return new Response("Telegram Bot Token is not configured", { status: 500 });
        }
        if (env.TELEGRAM_WEBHOOK_SECRET) {
          const secretHeader = request.headers.get("x-telegram-bot-api-secret-token");
          if (secretHeader !== env.TELEGRAM_WEBHOOK_SECRET) {
            return new Response("Unauthorized", { status: 403 });
          }
        }
        const { proverbs, explanations, meta } = await load(env);
        const bot = initBot(env as any, proverbs, explanations, meta, url.host);
        return webhookCallback(bot, "cloudflare-mod")(request);
      }

      // docs pointer (static — not subject to format negotiation)
      if (path === "/api") return J({ api: "ukr-proverbs", version: "v1", docs: "/api.html", openapi: "/api/v1/openapi.json",
        endpoints: ["/api/v1/search", "/api/v1/semantic", "/api/v1/random", "/api/v1/query", "/api/v1/proverb/:id", "/api/v1/export", "/api/v1/categories", "/api/v1/meta"] });
      if (path === "/api/openapi.json") return J(openapiDoc);

      // format negotiation (data endpoints); null => bad ?format
      const fmt = negotiate(qp.get("format"), request.headers.get("accept"));
      if (fmt === null) return J({ error: `unknown format '${qp.get("format")}'; use json|jsonl|xml|csv|tsv` }, 400);

      const { proverbs, explanations, meta, byId } = await load(env);
      const lim = () => integerParam(qp, "limit");
      const off = () => integerParam(qp, "offset");
      const eff = (l?: number, o?: number) => ({ limit: Math.min(Math.max(l ?? 50, 1), 200), offset: Math.max(o ?? 0, 0) });

      if (path === "/api/search") {
        const r = searchProverbs(proverbs, { q: qp.get("q") ?? undefined, category: qp.get("category") ?? undefined, source: qp.get("source") ?? undefined, limit: lim(), offset: off() });
        const e = eff(lim(), off());
        return respond(fmt, r.results as Rec[], { total: r.total, limit: e.limit, offset: e.offset, name: "search" });
      }
      if (path === "/api/query") {
        const has = qp.get("has_explanation");
        const r = queryProverbs(proverbs, {
          category: qp.get("category") ?? undefined, source: qp.get("source") ?? undefined,
          variant_group: qp.get("variant_group") ?? undefined,
          has_explanation: has === null ? undefined : has === "true",
          explanationIds: new Set(Object.keys(explanations)),
          limit: lim(), offset: off(),
        });
        const e = eff(lim(), off());
        return respond(fmt, r.results as Rec[], { total: r.total, limit: e.limit, offset: e.offset, name: "query" });
      }
      if (path === "/api/random") {
        const n = Math.min(Math.max(integerParam(qp, "n") ?? 1, 1), 50);
        const picked: Proverb[] = [];
        const seen = new Set<string>();
        for (let i = 0; i < n * 5 && picked.length < n; i++) {
          const p = randomProverb(proverbs, { category: qp.get("category") ?? undefined, source: qp.get("source") ?? undefined });
          if (p && !seen.has(p.id)) { seen.add(p.id); picked.push(p); }
          if (!p) break;
        }
        return respond(fmt, picked as Rec[], { total: picked.length, limit: n, offset: 0, name: "random" });
      }
      if (path === "/api/export") {
        const r = queryProverbs(proverbs, { category: qp.get("category") ?? undefined, source: qp.get("source") ?? undefined, unbounded: true });
        const withExpl = r.results.map((p) => ({ ...p, explanation: explanations[p.id] ?? "" })) as Rec[];
        return respond(fmt, withExpl, { total: r.total, withExplanation: true, name: "export" });
      }
      if (path === "/api/categories") {
        const counts = meta.per_category ?? {};
        return J(Object.entries(meta.taxonomy as Record<string, string>).map(([key, label]) => ({ key, label, count: counts[key] ?? 0 })));
      }
      if (path === "/api/meta") return J(meta);
      const m = path.match(/^\/api\/proverb\/(.+)$/);
      if (m) {
        const p = proverbs.find((x) => x.id === decodeURIComponent(m[1]));
        if (!p) return J({ error: "not found" }, 404);
        return respond(fmt, [{ ...p, explanation: explanations[p.id] ?? null }] as Rec[], { single: true, withExplanation: true, name: "proverb" });
      }
      if (path === "/api/semantic") {
        const q = (qp.get("q") ?? "").trim();
        if (!q) return J({ error: "missing q" }, 400);
        if (!env.AI || !env.VECTORIZE) return J({ error: "semantic search unavailable" }, 503);
        try {
          const { data } = await env.AI.run("@cf/baai/bge-m3", { text: [q] });
          const { matches } = await env.VECTORIZE.query(data[0], { topK: 100 });
          const minScore = qp.get("minScore") ? Number(qp.get("minScore")) : SEMANTIC_MIN_SCORE;
          const r = mapMatches(matches, byId, { category: qp.get("category") ?? undefined, source: qp.get("source") ?? undefined, minScore: Number.isFinite(minScore) ? minScore : SEMANTIC_MIN_SCORE, limit: lim() });
          const e = eff(lim(), 0);
          // score lives on the Scored records; csv/xml/tsv drop it (fixed cols)
          return respond(fmt, r.results as Rec[], { total: r.total, limit: e.limit, offset: 0, name: "semantic" });
        } catch { return J({ error: "semantic search failed" }, 502); }
      }
      const sim = path.match(/^\/api\/similar\/(.+)$/);
      if (sim) {
        if (!env.VECTORIZE) return J({ error: "semantic search unavailable" }, 503);
        const id = decodeURIComponent(sim[1]);
        try {
          const recs = await env.VECTORIZE.getByIds([id]);
          if (!recs.length) return J({ error: "not indexed" }, 404);
          const l = Math.min(Math.max(integerParam(qp, "limit") ?? 6, 1), 200);
          const { matches } = await env.VECTORIZE.query(recs[0].values, { topK: Math.min(l + 1, 100) });
          const r = mapMatches(matches, byId, { excludeId: id, limit: l });
          return respond(fmt, r.results as Rec[], { total: r.total, limit: l, offset: 0, name: "similar" });
        } catch { return J({ error: "similar lookup failed" }, 502); }
      }
      // Loaded on demand: the 1995-entry ID table must not weigh on every cold start.
      if (path === "/api/contra" || path.startsWith("/api/contra/")) {
        const { contraRoute } = await import("./contra-api");
        const contra = await contraRoute(path, qp, env);
        if (contra) return contra;
      }
      return J({ error: "unknown endpoint" }, 404);
    } catch (err: any) {
      console.error("Internal error:", err);
      return J({ error: "internal error" }, 500);
    }
  },

  async scheduled(event: any, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil((async () => {
      if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHANNEL_ID) {
        console.error("Telegram credentials missing for scheduled posting");
        return;
      }

      const get = async (p: string) => {
        const res = await env.ASSETS.fetch("https://assets" + p);
        if (!res.ok) throw new Error(`Failed to fetch ${p}: ${res.status}`);
        return res.json();
      };

      const [proverbs, explanations, meta] = await Promise.all([
        get("/data/proverbs.json") as Promise<Proverb[]>,
        get("/data/explanations.json") as Promise<Record<string, string>>,
        get("/data/meta.json") as Promise<any>,
      ]);

      const host = "verbacorpus.org";
      const byId = new Map(proverbs.map((p) => [p.id, p]));
      const bot = initBot(env as any, proverbs, explanations, meta, host);

      if (event.cron !== "0 6 * * *") {
        const n = await draftNews(bot.api, env, byId, host);
        console.log(`news cron: drafted ${n}`);
        return;
      }

      const pool = proverbs.filter((p) => {
        const t = p.text.trim();
        return /^[А-ЯІЇЄҐ]/.test(t) && t.length >= 18 && t.length <= 90 && t.split(/\s+/).length >= 4;
      });

      const pick = pool[dailyIndex(new Date().toISOString().slice(0, 10), pool.length)] ?? proverbs[0];
      const explanation = explanations[pick.id] || null;
      const formatted = formatProverbHtml(pick, explanation, meta.sources);

      const keyboard = new InlineKeyboard()
        .url("🔗 Читати на сайті", `https://${host}/p/${pick.id}`)
        .url("🎲 Випадкове", "https://t.me/verbacorpus_bot?start=random");

      const chatId = env.TELEGRAM_CHANNEL_ID!;
      const caption = `🎲 <b>Прислів'я дня</b>\n\n${formatted}`;
      await sendCardWithFallback(env, pick.id,
        (url) => bot.api.sendPhoto(chatId, url, { caption, parse_mode: "HTML", reply_markup: keyboard }),
        () => bot.api.sendMessage(chatId, caption, { parse_mode: "HTML", reply_markup: keyboard }));

      if (env.INSTAGRAM_ACCOUNT_ID && env.INSTAGRAM_ACCESS_TOKEN) {
        try {
          const ig = await crosspostProverbToInstagram(env as any, pick);
          if (ig.id) {
            console.log(`Successfully posted daily proverb ${pick.id} to Instagram (${ig.id})`);
          } else if (ig.error) {
            console.warn(`Instagram daily post skipped/failed: ${ig.error}`);
          }
        } catch (e) {
          console.error("Instagram daily post exception", e);
        }
      }

      console.log(`Successfully posted daily proverb ${pick.id} to Telegram`);
    })());
  }
};

export default { ...application, async fetch(request: Request, env: Env, ctx?: ExecutionContext): Promise<Response> {
  const local = env.VERBA_LOCAL_PREVIEW === '1', url = new URL(request.url);
  if (url.pathname === '/_diagnostics') return receiveDiagnostics(request, env.DIAGNOSTICS_LIMITER, local);
  if (local) {
    const path = url.pathname + url.search, target = publicHref(path, url, true);
    if (path !== target) return new Response(null, { status: 308, headers: { location: target } });
  }
  if (!local) {
    const target = canonicalAddress(url);
    if (target && ['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 308, headers: { location: target.href, 'cache-control': 'public, max-age=86400' } });
    if (target) request = new Request(target, request);
    if (url.pathname === '/sw.js' && isVerbaHost(url.hostname) && hostDirection(url.hostname) !== 'pro') {
      return new Response("self.addEventListener('install',()=>self.skipWaiting());self.addEventListener('activate',event=>event.waitUntil(self.registration.unregister()));", { headers: { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'no-cache' } });
    }
  }
  return withSiteShell(await application.fetch(request, env, ctx), request, local);
} };
