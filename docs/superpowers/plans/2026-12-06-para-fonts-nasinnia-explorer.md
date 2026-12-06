# para/fonts served by the Nasinnia explorer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `para.verbacorpus.org/fonts` and `/en/fonts` show a reader-grade Nasinnia explorer inside the Verba shell, fed by the public Nasinnia API.

**Architecture:** Nasinnia gains derived record fields, server-side filters/sort/pagination, an OTB export and a modular explorer (static ES modules under `/explorer/*`, no inline script or style). The Verba Worker routes `/fonts`, `/fonts/`, `/en/fonts` to `env.FONTS` (`/explorer?lang=..&embed=verba`) and `/fonts-explorer/*` to `/explorer/*`; the shell wraps the response. The UPA catalogue code stays as fallback.

**Tech Stack:** Nasinnia: plain ES modules, `node --test`, Cloudflare Worker + D1 + R2 + static assets, Playwright (new devDependency). Verba: TypeScript, vitest, Cloudflare Worker, GitHub Actions.

**Spec:** `/Users/dmytro/github/verbacorpus/docs/superpowers/specs/2026-12-06-para-fonts-nasinnia-explorer-design.md` (approved; every decision binding). Repos: `~/github/nasinnia` (N), `~/github/verbacorpus` (V), `~/github/upa-archive` (U, read-only except running one-off scripts).

## Global Constraints

- Nasinnia work happens on branch `feat/para-fonts-explorer` and lands on `main` only at the deploy gate (Task 11). Verba work happens on `feat/para-fonts-nasinnia-explorer` cut from `docs/para-fonts-explorer-design`; merge to `main` = production deploy (Task 12).
- No secrets in git. No new secrets are needed.
- Generated Ukrainian variants are separate, clearly marked records (`generated: true`, `derivedFrom`, `provenance.generator`); originals stay untouched (spec §5.1).
- The UPA catalogue code stays untouched (rollback path); `/font-index.json` and `/assets/font-library/*` keep going to UPA.
- `lab-*` fonts are not shown; `?font=lab-...` shows "not found" with a pre-filled search.
- The first list response is at most 50 KB (`/v1/fonts?perPage=36`, measured on the local catalogue).
- Every deploy (`catalog:sync`, `wrangler deploy`, Verba merge) needs Dmytro's explicit "yes" in the session. Never merge or deploy on your own.
- Nasinnia: JS without build, ES modules, tests `node --test`. The only new dependency is the devDependency `@playwright/test` (Task 6).
- `/fonts/spectral.css` and every other `/fonts/*` static file of Verba are not routed to Nasinnia.
- Explorer: no inline `<script>`, `<style>`, `style=` or `on*=` attributes (CSP `script-src 'self'` plus the shell nonce). Internal links are relative `?...`.
- Reserved query params `lang` (`uk|en`, default `en`) and `embed` (`verba`); filters never use them.
- Do not commit `.DS_Store`, `.stos/`, or the untracked `docs/card-previews/`, `editorial/`.
- Commit messages end with the attribution lines from the session system-reminder.

## Review Focus

1. Hostile or odd `?font=` (`<img src=x onerror=alert(1)>`, `lab-cut-12`, `../..`, empty, 300 chars): "not found" text with the id escaped, search pre-filled, nothing executed (Task 3 API 404; Task 8 e2e).
2. Filters with zero hits or junk values (`coverage=bogus`, `availability=bogus`, unknown `family`): sane defaults or an empty-state message, "show more" hidden (Task 3, Task 7).
3. Sample text edge cases: empty (falls back to default), emoji/astral/combining marks, 200+ chars (capped), repeated missing letters listed once, whitespace ignored (Task 8).
4. Metadata-only records (1 947 of 2 589): no preview, no download links, no broken thumbnails, a notice plus source link (Task 7, Task 8). The API answers 403 for their rasters.
5. Nasinnia API down, 5xx or slow: the explorer shows an error with a retry button, not a blank page; Verba answers 503 `no-store` when `FONTS` throws; CI says Nasinnia is down (Task 7, Task 9, Task 10). Also summaries in D1 that predate the derived fields must not make the API fail (Task 3).

## File structure

Nasinnia (N):
- `data/generated/*-ukgen.json` (new, 299 records) and the import in `scripts/import_upa_fonts.py`. `src/derived.js` (new): derived-field logic, single source of truth.
- `src/otb.js` (new): OTB writer ported from U. `test/fixtures/otb/*.otb` + `manifest.json` (new): UPA goldens.
- `src/explorer.js` (rewritten): HTML shell only. `src/assets.js` (new): Node-side static file lookup. `src/explorer-version.js` (generated).
- `public/explorer/{main,i18n,state,theme,api,sample,list,detail,glyphs}.js`, `public/explorer/explorer.css`, `public/_headers` (new). Pure modules (`i18n`, `state`, `theme`, `api`, `sample`) import nothing; `main.js` loads the rest with `import(`./x.js${version}`)` so one `?v=` versions every file.
- `e2e/*.spec.js`, `playwright.config.js`, `scripts/measure_first_render.mjs` (new).

Verba (V): `app/src/fonts-explorer.ts` (new), `app/src/index.ts` (modify), `app/test/fonts-explorer.test.ts` (new), `.github/workflows/ci.yml` (modify).

---

### Task 1: Import UPA's generated Ukrainian variants as separate records

**Files:**
- Modify: `N/scripts/import_upa_fonts.py` (new function `import_generated_variants(library, ids, ...)` called from `main()`), `N/scripts/validate_catalog.py` (accept the new fields), `N/src/imported-fonts.js` and its generator `N/scripts/generate_imported_fonts.py` (register the new data directory), `N/package.json` (`catalog:prepare` unchanged, it already walks `data/**`)
- Create: `N/data/generated/<originalId>-ukgen.json` (299 files), `N/test/generated.test.js`, `N/test/fixtures/generated-originals.json` (sha256 of every original record file, taken before the import)
- Source: `U/data/font-library/index.json` records with `generated: true` and `available: true`, excluding `lab-*` (the 299 of `U/site/dist/font-index.json` with `generated: true, available: true`, id not starting `lab-`); their bytes are `U/data/font-library/<record.file>`, decoded by the existing `decode_bin(raw_bytes, width, height)`.

**Interfaces:**
- Produces, per generated record: `id: "<originalId>-ukgen"`, `generated: true`, `tags` = original's tags plus `"generated"` and `"ukrainian"` (never `frames` or `editor`), `derivedFrom: "<originalId>"` (UPA id resolved by exact match, else `resolveAlias`; if Nasinnia has no such original the UPA id is kept), `sourceType: "derivative"`, `availability: "downloadable"`, `license` from the UPA licence entry for the record, `source` copied from the UPA record, and `provenance: { generator: { name: "UPA letter generator", repository: "upa-archive", draftRevision, sourceSnapshot, sourceSha256 }, notes: "Generated Ukrainian additions; experimental, not typographically reviewed." }`. `displayName` = `"<original displayName> · UK generated"`.
- Originals: no existing `data/**` file other than the new directory changes.

- [ ] **Step 0: Branch.** `cd ~/github/nasinnia && git switch -c feat/para-fonts-explorer`.
- [ ] **Step 1: Pin the originals.** Before touching the importer, write `test/fixtures/generated-originals.json` with `{ "<path under data/>": "<sha256>" }` for every existing `data/**/*.json` (script one-liner, committed).
- [ ] **Step 2: Write failing tests** in `test/generated.test.js`:
```js
test("every UPA generated, available, non-lab record is imported once as <id>-ukgen", () => {
  const expected = JSON.parse(readFileSync(`${UPA_FIXTURE}`)).count;          // count recorded from the UPA build by the importer
  const generated = fonts.filter(f => f.generated === true);
  assert.equal(generated.length, expected);
  assert.equal(expected, 299);                                              // value of the UPA build on 2026-12-06; update only with a new UPA build
  assert.equal(new Set(generated.map(f => f.id)).size, generated.length);
  assert.ok(generated.every(f => f.id.endsWith("-ukgen") && f.tags.includes("generated") && !f.tags.includes("frames")));
});
test("generated records link to their original and to UPA's generator", () => {
  const g = byId("acer-vga-8x8-ukgen");
  assert.equal(g.derivedFrom, "acer-vga-8x8"); assert.ok(byId("acer-vga-8x8"));
  assert.equal(g.provenance.generator.repository, "upa-archive");
  assert.match(g.provenance.generator.sourceSha256, /^[0-9a-f]{64}$/);
  assert.equal(ukrainianCoverage(g.glyphData), 66);
});
test("originals are byte-for-byte unchanged", () => {
  const pinned = JSON.parse(readFileSync("test/fixtures/generated-originals.json"));
  for (const [path, sha] of Object.entries(pinned)) assert.equal(sha256(readFileSync(`data/${path}`)), sha, path);
});
test("generated records satisfy the catalogue validation and licence rules", () => {
  for (const f of fonts.filter(f => f.generated)) assert.equal(f.license.redistributionAllowed, true, f.id);
});
```
The importer writes the UPA-side count to `test/fixtures/generated-count.json` (`{ "count": 299 }`, sourced from the UPA build) so the test never hard-codes a stale number silently; `UPA_FIXTURE` is that file. (`ukrainianCoverage` is implemented in Task 2: temporarily inline the coverage check or run this step's coverage assertion after Task 2.)
- [ ] **Step 3: Run** `node --test test/generated.test.js`. Expected: FAIL.
- [ ] **Step 4: Implement** `import_generated_variants` (run `UPA_ROOT=~/github/upa-archive python3 scripts/import_upa_fonts.py`, after `pnpm fonts:pack` in U), regenerate `src/imported-fonts.js`, run `npm run validate`.
- [ ] **Step 5: Run** `node --test`. Expected: PASS; also `python3 scripts/validate_catalog.py` passes (duplicate ids, licence rules, glyph counts).
- [ ] **Step 6: Commit** `feat(catalog): import UPA's generated Ukrainian variants as separate records`.

### Task 2: Derived fields `ukrainian`, `libraryAvailability`, `editorFontId`, `generatedVariant`

**Files:**
- Create: `N/src/derived.js`, `N/scripts/derive_fields.mjs`, `N/scripts/compare_with_upa.mjs`, `N/test/derived.test.js`
- Modify: `N/src/catalog.js` (export `fonts` through `annotateCatalog`), `N/scripts/publish_catalog.py:15-16` (summary keys `ukrainian`, `libraryAvailability`, `editorFontId`, `generated`, `derivedFrom`, `generatedVariant`; merge `dist/derived-fields.json`), `N/scripts/sync_catalog.sh` (run `node scripts/derive_fields.mjs` before `publish_catalog.py`), `N/package.json` (`catalog:prepare` runs derive first)

**Interfaces:**
- Produces:
  - `UKRAINIAN_ALPHABET` (66 letters, same string as `U/src/core/font-catalog.ts:3`).
  - `FRAME_EDITOR_IDS: readonly string[]` = the 22 ids of `FRAME_FONT_IDS` (`U/site/scripts/frame-fonts.ts:9`), copied verbatim.
  - `editorFontIdFor(recordId: string): string | undefined`: the editor id whose `resolveAlias(id)` equals `recordId` (no UPA-index fixture, no sha rule; spec §5.1).
  - `ukrainianCoverage(glyphData): number` (letters whose glyph exists with a non-zero row).
  - `withDerived(font): font` adding `ukrainian: number|null` (null without `glyphData` and without a stored value), `libraryAvailability: "editor"|"raster"|"metadata"`, `editorFontId?`. Stored values win (D1 summaries carry them). Memoised in a `WeakMap`.
  - `annotateCatalog(fonts): font[]` = `withDerived` on each plus `generatedVariant: "<id>-ukgen"` on every original that has a generated record (from `derivedFrom`).
- Naming: `availability` (`downloadable|metadata-only`) stays; the spec's new values live in `libraryAvailability`; the query param stays `availability=editor|raster|metadata` (Task 3).

- [ ] **Step 1: Write failing tests** in `test/derived.test.js`:
```js
test("counts the 66 Ukrainian letters that have ink", () => {
  assert.equal(UKRAINIAN_ALPHABET.length, 66);
  assert.equal(withDerived(byId("texted-vga-8x16")).ukrainian, 66);
  assert.equal(withDerived(byId("everexme-5x8")).ukrainian, 0);
  assert.equal(ukrainianCoverage([{ codepoint: "U+0410", rows: ["00", "00"] }]), 0);   // blank rows do not count
});
test("metadata-only records have null coverage and libraryAvailability metadata", () => {
  const f = withDerived(byId("hoard-acorn-bbc-bbc-master"));
  assert.equal(f.ukrainian, null); assert.equal(f.libraryAvailability, "metadata");
});
test("editorFontId lands on the 22 records the editor aliases resolve to", () => {
  assert.equal(FRAME_EDITOR_IDS.length, 22);
  const marked = fonts.filter(f => f.editorFontId).map(f => f.id).sort();
  assert.deepEqual(marked, fonts.filter(f => f.tags.includes("frames")).map(f => f.id).sort());
  assert.equal(marked.length, 22);
  assert.equal(byId("verba-cozette-13x15").editorFontId, "cozette");
  assert.equal(byId("texted-cozette-13x15").editorFontId, "cozette_full");
  assert.equal(byId("texted-bios-8x8").editorFontId, "bios_8x8");
  assert.equal(byId("verba-master-512-m7-bold").editorFontId, "verba_master-512-m7-bold");
  assert.equal(byId("master-512-2y-bold").editorFontId, undefined);          // the old 23rd pair is gone
  assert.equal(byId("amstrad-pc").editorFontId, undefined);                  // unreviewed original
});
test("libraryAvailability: editor, raster (incl. generated), metadata", () => {
  assert.equal(byId("texted-vga-8x16").libraryAvailability, "editor");
  assert.equal(byId("everexme-5x8").libraryAvailability, "raster");
  assert.equal(byId("acer-vga-8x8-ukgen").libraryAvailability, "raster");
});
test("originals point to their generated variant", () => assert.equal(byId("acer-vga-8x8").generatedVariant, "acer-vga-8x8-ukgen"));
test("stored derived values win; summaries without them do not throw", () => {
  assert.equal(withDerived({ id: "x", availability: "downloadable", ukrainian: 12 }).ukrainian, 12);
  assert.equal(withDerived({ id: "x", availability: "downloadable" }).ukrainian, null);
});
```
- [ ] **Step 2: Run** `node --test test/derived.test.js`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement** `src/derived.js` and wire `catalog.js`.
- [ ] **Step 4: `scripts/derive_fields.mjs`** writes `dist/derived-fields.json` (`{ id: { ukrainian, libraryAvailability, editorFontId?, generatedVariant? } }`) from `annotateCatalog(fonts)`. `publish_catalog.py` `summary()` copies the keys listed above from it and fails loudly if the file is missing. Update `package.json` and `sync_catalog.sh`.
- [ ] **Step 5: `scripts/compare_with_upa.mjs`** prints, for ids shared with the UPA index (exact id or `-ukgen` mapped back), every record whose `ukrainian` differs, with counts. Run it; keep the output for Task 11. After Task 1 the generated records should match UPA's 66/66 (one has 33); originals stay 0.
- [ ] **Step 6: Run** `node --test`. Expected: PASS.
- [ ] **Step 7: Commit** `feat(catalog): ukrainian coverage, libraryAvailability, editorFontId and generatedVariant`.

### Task 3: `/v1/fonts` filters, sorting, families, licence text, `?font=` resolution

**Files:**
- Modify: `N/src/api.js` (list branch around `parts.length === 1`; `/v1` index; new routes), `N/src/worker.js` (route `/v1/families`, `/v1/fonts/{id}/license`; apply `withDerived` to R2 records), `N/openapi.yaml`, `N/README.md`
- Test: `N/test/api.test.js` (extend)

**Interfaces:**
- Consumes: `withDerived` (Task 2).
- Produces:
  - `GET /v1/fonts?q&family&coverage=full&availability=editor|raster|metadata&width&height&license&page&perPage` → `{ data: Summary[], pagination: { page, perPage, total } }`, `perPage <= 100` as today. `Summary` carries `ukrainian`, `libraryAvailability`, `editorFontId?`. `family` is an exact match; `coverage=full` means `ukrainian === 66`. Invalid `coverage`/`availability` values answer 400 `INVALID_QUERY`.
  - Fixed sort, done by the API: `libraryAvailability` rank (editor, raster, metadata), then `displayName` via `Intl.Collator("en")`, then `id`.
  - The list body is serialised compactly (no indent) to stay under the size cap.
  - `GET /v1/families` → `{ data: [{ family: string, count: number }] }` sorted by family.
  - `GET /v1/fonts/{id}/license` → `text/plain; charset=utf-8` `licenseText`; 404 `LICENSE_TEXT_NOT_FOUND` when the record has none. Needed because detail responses must not carry licence text (existing test).
  - `GET /v1/fonts/{id}` already resolves aliases and adds `requestedId`; it must include the derived fields.

- [ ] **Step 1: Write failing tests** in `test/api.test.js`:
```js
test("filters by family, coverage and availability across all records", async () => {
  const all = await (await get("/v1/fonts?perPage=1")).json();
  assert.equal(all.pagination.total, fonts.length);                       // metadata-only included
  const meta = await (await get("/v1/fonts?availability=metadata&perPage=1")).json();
  assert.equal(meta.pagination.total, 1947);
  const editor = await (await get("/v1/fonts?availability=editor&perPage=100")).json();
  assert.equal(editor.pagination.total, 22);
  const full = await (await get("/v1/fonts?coverage=full&perPage=100")).json();
  assert.ok(full.data.every(f => f.ukrainian === 66));
  const gen = await (await get("/v1/fonts?coverage=full&q=ukgen&perPage=100")).json();
  assert.ok(gen.pagination.total >= 298);                                     // generated variants count (one has 33/66)
  const fam = await (await get("/v1/fonts?family=IBM&perPage=100")).json();
  assert.ok(fam.data.length > 0 && fam.data.every(f => f.family === "IBM"));
});
test("sorts editor fonts first, then rasters, then metadata, then by name", async () => {
  const page = (await (await get("/v1/fonts?perPage=100")).json()).data;
  const rank = { editor: 0, raster: 1, metadata: 2 };
  for (let i = 1; i < page.length; i++) assert.ok(rank[page[i - 1].libraryAvailability] <= rank[page[i].libraryAvailability]);
});
test("paginates past the old 100 ceiling and past the last page", async () => {
  const p3 = await (await get("/v1/fonts?page=3&perPage=100")).json();
  assert.equal(p3.data.length, 100);
  const far = await get("/v1/fonts?page=9999&perPage=36");
  assert.equal(far.status, 200); assert.deepEqual((await far.json()).data, []);
});
test("rejects junk filter values", async () => {
  for (const q of ["coverage=bogus", "availability=bogus"]) assert.equal((await get(`/v1/fonts?${q}`)).status, 400, q);
});
test("the first explorer page stays under 50 KB", async () => {
  const body = await (await get("/v1/fonts?perPage=36")).text();
  assert.ok(Buffer.byteLength(body) <= 50 * 1024, String(Buffer.byteLength(body)));
});
test("resolves canonical ids and UPA aliases and never serves lab fonts", async () => {
  const canonical = await (await get("/v1/fonts/texted-vga-8x16")).json();
  assert.equal(canonical.editorFontId, "vga_8x16");
  const alias = await (await get("/v1/fonts/spleen_6x12")).json();
  assert.equal(alias.id, "texted-spleen-6x12"); assert.equal(alias.requestedId, "spleen_6x12");
  assert.equal((await get("/v1/fonts/cozette")).status, 200);
  assert.equal((await get("/v1/fonts/lab-cut-12")).status, 404);
});
test("serves families and licence text", async () => {
  const fams = (await (await get("/v1/families")).json()).data;
  assert.ok(fams.some(f => f.family === "IBM" && f.count > 1));
  const lic = await get("/v1/fonts/texted-vga-8x16/license");
  assert.match(lic.headers.get("content-type"), /text\/plain/); assert.match(await lic.text(), /Bundled bitmap font attribution/);
  assert.equal((await get("/v1/fonts/everexme-5x8/license")).status, 404);
});
test("the Worker lists D1 summaries that predate the derived fields", async () => { /* stub env as in the existing D1 test, summary without ukrainian: expect 200 and ukrainian null */ });
```
- [ ] **Step 2: Run** `node --test test/api.test.js`. Expected: new tests FAIL.
- [ ] **Step 3: Implement** the list changes in `handle()` (map catalog through `withDerived`, filter, sort, slice) and the two new routes. In `worker.js` the `/v1/fonts/{id}` branch applies `withDerived` to the R2 record and routes `/v1/families` to the D1 summaries. Update `openapi.yaml` and README (new params, routes, `otb` is added in Task 4).
- [ ] **Step 4: Run** `node --test`. Expected: PASS (adjust the existing explorer test only in Task 5).
- [ ] **Step 5: Commit** `feat(api): filters, fixed sort, families and licence text`.

### Task 4: OTB export with byte parity against UPA goldens

**Files:**
- Create: `N/src/otb.js`, `N/scripts/make_otb_goldens.ts`, `N/scripts/validate_otb.py`, `N/test/otb.test.js`, `N/test/fixtures/otb/<nasinnia-id>.otb` (22), `N/test/fixtures/otb/manifest.json`
- Modify: `N/src/api.js` (`download` branch, error message listing formats), `N/openapi.yaml`, `N/README.md`

**Interfaces:**
- Produces: `otbFont(record): PageBitmapFontLike` (adapter) and `bitmapFontOtb(font): Uint8Array` in `src/otb.js`; `GET /v1/fonts/{id}/download?format=otb` → `application/octet-stream`, `content-disposition: attachment; filename="<id>.otb"`, 404 `EXPORT_NOT_AVAILABLE` when the cell is outside 3..32 x 3..64 or rows fail the UPA `validate()` rules, 403 for metadata-only (existing guard).
- Adapter mapping (identity fields come from the Nasinnia record, glyph tables are exact): `id = record.id`, `name = record.displayName`, `family = record.family`, `width/height = cell`, `baseline = metrics.baseline`, `glyphs[cp] = rows` as integers from the hex rows, `licenseText = record.licenseText ?? ""` (fallback: licence name plus attribution), `sourceSha256 = record.source.fileSha256 ?? ""`, `source = record.source.url`, `modifications = record.provenance?.modifications ?? ""`.
- Port source: `U/src/core/font-export.ts` lines 6-15 (`validate`, `ordered`, `ascii`, `familyName`), 29-74 (`bytes`, `join`, `checksum`, `utf16`, `bitmapFontOtb`). Port as plain JS (strip types), no behaviour change; the `2026-11-13T00:00:00Z` head date stays.

- [ ] **Step 1: Generate the goldens once from U.** `scripts/make_otb_goldens.ts` takes `UPA_ROOT`, loads the 22 frame fonts with `assembleFrameFonts(root)` from `U/site/scripts/frame-fonts.ts` (run `pnpm fonts:pack` first), maps each UPA id to its Nasinnia id with `data/aliases.json`, calls UPA's `bitmapFontOtb({ ...upaFont, id: record.id, name: record.displayName, sourceSha256: record.source.fileSha256 ?? upaFont.sourceSha256 })` and writes `test/fixtures/otb/<nasinnia-id>.otb` plus `manifest.json` (`{ id: sha256 }`). Run: `cd ~/github/upa-archive && npx tsx ~/github/nasinnia/scripts/make_otb_goldens.ts`. The fixtures are committed; the script is committed and not run in CI. Parity therefore proves the port is byte-exact for identical input; identity fields differ from UPA's by design (spec gap, reported).
- [ ] **Step 2: Write failing tests** in `test/otb.test.js`:
```js
test("OTB output is byte-identical to the UPA goldens for the 22 frame fonts", () => {
  const manifest = JSON.parse(readFileSync("test/fixtures/otb/manifest.json"));
  assert.equal(Object.keys(manifest).length, 22);
  for (const id of Object.keys(manifest)) {
    const golden = readFileSync(`test/fixtures/otb/${id}.otb`);
    assert.deepEqual(Buffer.from(bitmapFontOtb(otbFont(byId(id)))), golden, id);
  }
});
test("download format otb is served with an attachment header", async () => {
  const r = await get("/v1/fonts/texted-vga-8x16/download?format=otb");
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("content-disposition"), 'attachment; filename="texted-vga-8x16.otb"');
  const bytes = Buffer.from(await r.arrayBuffer());
  assert.equal(bytes.readUInt32BE(0), 0x00010000);                       // sfnt version
});
test("every downloadable font either exports OTB or answers EXPORT_NOT_AVAILABLE", async () => {
  for (const f of fonts.filter(f => f.availability === "downloadable")) {
    const r = await get(`/v1/fonts/${f.id}/download?format=otb`);
    assert.ok(r.status === 200 || r.status === 404, `${f.id} ${r.status}`);
  }
});
test("metadata-only records cannot be exported as OTB", async () => {
  assert.equal((await get("/v1/fonts/hoard-acorn-bbc-bbc-master/download?format=otb")).status, 403);
});
```
- [ ] **Step 3: Run** `node --test test/otb.test.js`. Expected: FAIL.
- [ ] **Step 4: Implement** `src/otb.js` (port + adapter) and the `format === "otb"` branch.
- [ ] **Step 5: Run** `node --test`. Expected: PASS. If one frame font differs, fix the adapter or the port, never the golden.
- [ ] **Step 6: Independent check.** `scripts/validate_otb.py` (needs `pip install fonttools`, not a project dependency, not run by `npm test`): for the 22 goldens, open with `TTFont(path, checkChecksums=2)` and compare glyph bitmaps with `rows`, as `U/scripts/validate-font-exports.py:21-48` does. Run it once and keep the output line.
- [ ] **Step 7: Commit** `feat(api): OTB download ported from UPA with byte-parity goldens`.

### Task 5: Explorer shell, modules, i18n, theme, params, static assets

**Files:**
- Rewrite: `N/src/explorer.js` (HTML shell). Create: `N/src/assets.js`, `N/scripts/explorer_version.mjs` (writes `src/explorer-version.js`), `N/public/_headers`, `N/public/explorer/{main,i18n,state,theme,api,sample}.js`, `N/public/explorer/explorer.css`, `N/test/explorer.test.js`
- Modify: `N/src/server.js` (serve `/explorer/<file>` through `assets.js`, pass the request to `explorerResponse`), `N/src/worker.js` (pass the request), `N/wrangler.jsonc` (`"assets": { "directory": "./public", "binding": "ASSETS" }`, run_worker_first stays default so assets bypass the Worker), `N/package.json` (`predeploy` and `deploy:dry-run` run `explorer_version.mjs`), `N/test/api.test.js` (old explorer test)
- Move: the current inline explorer logic is retired; the glyph inspector is rebuilt in Task 8.

**Interfaces:**
- Produces: `explorerResponse(request?: Request): Response`; `assetResponse(pathname: string, search: string): Response | null` (Node only); `explorerVersion: string` (first 12 hex chars of the sha256 over the sorted `public/explorer/*` contents).
- HTML contract: `<html lang="uk|en" data-nasinnia-explorer data-embed="verba"|absent data-api-base="https://nasinnia.miwaniza.workers.dev/v1"|"">`; assets at `/explorer/<file>?v=<version>`, or `/fonts-explorer/<file>?v=<version>` when `embed=verba`; standalone has `<header class="site-header">`, `<footer>` (direct child of `body`), a `[data-theme-toggle]` button and `<a class="skip-link">`; embed omits all four.
- CSP header, exact: `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: https://nasinnia.miwaniza.workers.dev; connect-src 'self' https://nasinnia.miwaniza.workers.dev; font-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`.
- `i18n.js`: `strings: { uk: Record<string,string>, en: Record<string,string> }`, `resolveLang(value: string|null): "uk"|"en"` (default `en`), `translate(lang, key, vars?): string`. Keys, at minimum: `title, skip, search, family, coverage, coverage.full, availability, availability.editor, availability.raster, availability.metadata, sample, sample.default, sample.missing, badge.editor, open.editor, license, source, download.bdf, download.otb, download.png, download.json, notFound, retry, loading, more, results, error, metadataOnly, theme, langSwitch, badge.generated, generated.note, open.original, open.generated`. `sample.default` is `Їжак, ґанок і Україна` in both languages.
- `theme.js`: `resolveTheme(attr: string|null, prefersDark: boolean): "light"|"dark"`, `initTheme(root, media, store, embed)`: embed never writes `data-theme` (the shell's `site-shell.js` owns it); standalone sets it from `localStorage.theme` or the media query. CSS variables live under `html[data-theme="light"]` and `html[data-theme="dark"]` (spec §5.2).
- `state.js`: `RESERVED = ["lang", "embed"]`; `parseState(search: string): { font: string, q: string, family: string, coverage: "any"|"full", availability: "any"|"editor"|"raster"|"metadata" }` (junk values become defaults); `toSearch(state, reserved: URLSearchParams): string` (omits defaults, keeps reserved params); `languageHref(targetLang, location, embed): string` (embed: `/fonts` or `/en/fonts` plus the same query; standalone: same path with `?lang=`).

- [ ] **Step 1: Write failing tests** in `test/explorer.test.js`:
```js
test("the shell has no inline script, style or event handler", async () => {
  const body = await explorerResponse(new Request("http://x/explorer")).text();
  assert.doesNotMatch(body, /<script(?![^>]*\bsrc=)/); assert.doesNotMatch(body, /<style|\sstyle=|\son[a-z]+=/);
});
test("sends the exact CSP", () => {
  assert.equal(explorerResponse().headers.get("content-security-policy"), "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: https://nasinnia.miwaniza.workers.dev; connect-src 'self' https://nasinnia.miwaniza.workers.dev; font-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
});
test("lang and embed params", async () => {
  const uk = await explorerResponse(new Request("http://x/explorer?lang=uk")).text(); assert.match(uk, /<html lang="uk"/);
  assert.match(await explorerResponse(new Request("http://x/explorer?lang=fr")).text(), /<html lang="en"/);
  const embed = await explorerResponse(new Request("http://x/explorer?lang=en&embed=verba")).text();
  assert.match(embed, /data-embed="verba"/); assert.match(embed, /src="\/fonts-explorer\/main\.js\?v=[0-9a-f]{12}"/);
  assert.match(embed, /data-api-base="https:\/\/nasinnia\.miwaniza\.workers\.dev\/v1"/);
  assert.doesNotMatch(embed, /site-header|data-theme-toggle|skip-link|<footer/);
  const own = await explorerResponse(new Request("http://x/explorer")).text();
  assert.match(own, /data-api-base=""/); assert.match(own, /site-header/); assert.match(own, /data-theme-toggle/);
});
test("explorer-version.js matches the files", () => assert.equal(explorerVersion, computeVersion("public/explorer")));
test("uk and en dictionaries have the same keys and no empty value", () => {
  assert.deepEqual(Object.keys(strings.uk).sort(), Object.keys(strings.en).sort());
  for (const lang of ["uk", "en"]) for (const [k, v] of Object.entries(strings[lang])) assert.ok(v.trim(), k);
});
test("every translate('...') key used in public/explorer exists", () => { /* grep translate\(\w+, "key" and t\("key" in public/explorer/*.js */ });
test("parseState sanitises and toSearch keeps reserved params", () => {
  assert.deepEqual(parseState("?coverage=bogus&availability=nope&q=a&font=cozette"), { font: "cozette", q: "a", family: "", coverage: "any", availability: "any" });
  assert.equal(toSearch({ font: "", q: "", family: "", coverage: "full", availability: "any" }, new URLSearchParams("lang=uk&embed=verba")), "?coverage=full&lang=uk&embed=verba");
});
test("resolveTheme prefers the attribute, then the media query", () => {
  assert.equal(resolveTheme("dark", false), "dark"); assert.equal(resolveTheme(null, true), "dark"); assert.equal(resolveTheme("x", false), "light");
});
test("assetResponse serves explorer files and refuses traversal", () => {
  assert.equal(assetResponse("/explorer/main.js", "?v=abc").headers.get("cache-control"), "public, max-age=31536000, immutable");
  assert.match(assetResponse("/explorer/explorer.css", "").headers.get("content-type"), /text\/css/);
  assert.equal(assetResponse("/explorer/../package.json", ""), null);
});
```
Update the old `renders an API-driven browser explorer document` test in `api.test.js` to the new contract.
- [ ] **Step 2: Run** `node --test test/explorer.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** the modules and shell. `main.js` reads the three data attributes, imports sibling modules via `import(new URL(`./i18n.js${new URL(import.meta.url).search}`, import.meta.url))`, and for now renders a title and the translated "loading" text. `_headers`: `/explorer/*` gets `Cache-Control: public, max-age=31536000, immutable`. HTML responses keep `cache-control: no-cache`.
- [ ] **Step 4: Run** `node --test` and `npm run deploy:dry-run`. Expected: PASS; dry run bundles with the assets directory.
- [ ] **Step 5: Commit** `feat(explorer): modular shell with uk/en dictionary, theme, embed params and static assets`.

### Task 6: Playwright harness (new devDependency) and shell specs

**Files:**
- Create: `N/playwright.config.js`, `N/e2e/shell.spec.js`, `N/scripts/measure_first_render.mjs`
- Modify: `N/package.json` (devDependency `@playwright/test` pinned to `1.64.1`, the version U uses; script `"test:e2e": "playwright test"`), `N/.gitignore` (`test-results/`, `playwright-report/`), `N/package-lock.json` (created by `npm install`; commit it, `.github/workflows/verify.yml` runs `npm ci`)

**Interfaces:**
- Config: `testDir: "./e2e"`, `testMatch: "*.spec.js"` (so `node --test` never picks them up), projects `chromium` and `webkit`, `webServer: { command: "npm start", env: { PORT: "8791" }, url: "http://127.0.0.1:8791/explorer", reuseExistingServer: false }`, `use.baseURL: "http://127.0.0.1:8791"`. Test data is the bundled catalogue served by `npm start` (all three availabilities, aliases, partial coverage); no separate fixture.
- `measure_first_render.mjs <url> <cardSelector>`: opens the URL in Chromium and prints `ttfb`, transferred bytes and milliseconds until the first `cardSelector` element has a loaded image. Used before and after the switch (Task 11/12).

- [ ] **Step 1: Declare the dependency in the plan's own words to Dmytro** in the commit message: `chore: add @playwright/test as devDependency`. Run `npm install --save-dev --save-exact @playwright/test@1.64.1 && npx playwright install chromium webkit`.
- [ ] **Step 2: Write failing specs** in `e2e/shell.spec.js`:
```js
test("renders in English by default and in Ukrainian with lang=uk", async ({ page }) => {
  await page.goto("/explorer"); await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.goto("/explorer?lang=uk"); await expect(page.locator("html")).toHaveAttribute("lang", "uk");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Каталог");
});
test("theme follows prefers-color-scheme and the toggle", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" }); await page.goto("/explorer");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.locator("[data-theme-toggle]").click(); await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});
test("embed mode does not set the theme and has no own chrome", async ({ page }) => {
  await page.goto("/explorer?embed=verba"); await expect(page.locator("html")).not.toHaveAttribute("data-theme", /.+/);
  await expect(page.locator(".site-header, [data-theme-toggle]")).toHaveCount(0);
  await page.evaluate(() => { document.documentElement.dataset.theme = "dark"; document.dispatchEvent(new Event("verba-theme")); });
  await expect(page.locator("body")).toHaveCSS("background-color", /.+/);
});
test("no console errors and no CSP violations on load", async ({ page }) => { /* collect console + securitypolicyviolation, expect none */ });
```
- [ ] **Step 3: Run** `npm run test:e2e`. Expected: FAIL (headline and toggle not yet built); implement the standalone chrome (title, toggle, skip link) in `main.js`/`explorer.css` until PASS in both browsers.
- [ ] **Step 4: Run** `npm test` (node) and `npm run test:e2e`. Expected: both PASS.
- [ ] **Step 5: Commit** `test(explorer): Playwright harness (Chromium, WebKit) and shell specs`.

### Task 7: Reader list: URL state, filters, show-more, lazy thumbnails

**Files:**
- Create: `N/public/explorer/list.js`; extend `N/public/explorer/{main,api,state}.js`, `explorer.css`
- Test: `N/test/explorer-api.test.js` (pure `api.js`), `N/e2e/list.spec.js`

**Interfaces:**
- Consumes: `/v1/fonts`, `/v1/families` (Task 3); `parseState`, `toSearch` (Task 5).
- Produces in `api.js`: `createApi(base: string, fetchFn = fetch)` returning `{ listFonts(state, page): Promise<{ data, pagination }>, families(): Promise<{family,count}[]>, getFont(id): Promise<Font>, thumbUrl(id, lang): string }` and `class ApiError extends Error { status: number; code: string }`. `PAGE_SIZE = 36` (request `perPage=36`). `listFonts` maps state to `q, family, coverage=full, availability` and omits defaults.
- Pagination decision: "show more" appends the next API page (36 cards each, no `page` in the URL). Thumbnails: `<img loading="lazy">` with `thumbUrl` = `/preview?format=svg&scale=2&text=<first 12 letters of the sample>&foreground=1b1b18&background=ffffff` on a fixed light tile in both themes; metadata-only cards have no image. Family filter is `<input type="search" list="families">` backed by a `<datalist>`.
- DOM contract for tests: cards are `[data-font-card="<id>"]`, each with name, `W×H`, `N / 66`, an availability badge (`[data-generated-badge]` on generated records); controls `#q`, `#family`, `#coverage`, `#availability`, `#show-more`, `#count`; error state `[role="alert"]` with `#retry`.
- The URL is updated with `history.replaceState` using `toSearch`; the UK/EN link is rewritten with `languageHref`.

- [ ] **Step 1: Write failing tests.** `explorer-api.test.js`: with a fake `fetchFn`, `listFonts({q:"vga",family:"",coverage:"full",availability:"editor",font:""}, 2)` requests exactly `/v1/fonts?q=vga&coverage=full&availability=editor&page=2&perPage=36`; a 404 body `{error:{code:"FONT_NOT_FOUND"}}` rejects with `ApiError` `status 404`. `list.spec.js`:
```js
test("first page shows 36 cards, counts and show-more loads the next 36", async ({ page }) => {
  await page.goto("/explorer?lang=en");
  await expect(page.locator("[data-font-card]")).toHaveCount(36);
  await page.locator("#show-more").click(); await expect(page.locator("[data-font-card]")).toHaveCount(72);
});
test("filters and search are reflected in the address and survive reload", async ({ page }) => {
  await page.goto("/explorer?availability=editor&coverage=full&q=vga");
  await expect(page.locator("#availability")).toHaveValue("editor");
  const n = await page.locator("[data-font-card]").count(); expect(n).toBeGreaterThan(0);
  await page.locator("#q").fill("cozette");
  await expect(page).toHaveURL(/q=cozette/); await page.reload(); await expect(page.locator("#q")).toHaveValue("cozette");
});
test("junk filters fall back to defaults and zero hits show an empty state", async ({ page }) => {
  await page.goto("/explorer?coverage=bogus&availability=nope"); await expect(page.locator("#coverage")).toHaveValue("any");
  await page.locator("#q").fill("zzzzzz-no-such-font"); await expect(page.getByText(/No fonts match|Немає шрифтів/)).toBeVisible();
  await expect(page.locator("#show-more")).toBeHidden();
});
test("generated variants carry the marking and are found by the coverage filter", async ({ page }) => {
  await page.goto("/explorer?coverage=full&q=acer-vga-8x8-ukgen");
  const card = page.locator('[data-font-card="acer-vga-8x8-ukgen"]');
  await expect(card).toBeVisible(); await expect(card.locator("[data-generated-badge]")).toBeVisible(); await expect(card).toContainText("66 / 66");
});
test("metadata-only cards have a badge and no thumbnail; others lazy-load", async ({ page }) => {
  await page.goto("/explorer?availability=metadata"); await expect(page.locator("[data-font-card] img")).toHaveCount(0);
  await page.goto("/explorer?availability=editor"); await expect(page.locator("[data-font-card] img").first()).toHaveAttribute("loading", "lazy");
});
test("the first list request is at most 50 KB", async ({ page }) => { /* page.on('response') for /v1/fonts?...perPage=36, body size <= 51200 */ });
test("an API failure shows an error and retry recovers", async ({ page }) => {
  await page.route("**/v1/fonts?**", r => r.abort()); await page.goto("/explorer");
  await expect(page.locator('[role="alert"]')).toBeVisible();
  await page.unroute("**/v1/fonts?**"); await page.locator("#retry").click(); await expect(page.locator("[data-font-card]").first()).toBeVisible();
});
test("language link keeps the query", async ({ page }) => {
  await page.goto("/explorer?q=vga&lang=en"); await expect(page.locator("[data-language]")).toHaveAttribute("href", /q=vga/);
});
```
- [ ] **Step 2: Run** `node --test test/explorer-api.test.js` and `npx playwright test e2e/list.spec.js`. Expected: FAIL.
- [ ] **Step 3: Implement** `api.js`, `list.js`, wiring in `main.js`. Use `textContent`/`createElement`, never `innerHTML` with API data (Review Focus 1). Debounce `#q` by 250 ms and ignore stale responses (request counter).
- [ ] **Step 4: Run** `npm test && npm run test:e2e`. Expected: PASS (Chromium and WebKit).
- [ ] **Step 5: Commit** `feat(explorer): filterable list with URL state, show-more and lazy thumbnails`.

### Task 8: Reader detail: specimen, coverage, editor link, licence, downloads, not-found, glyph inspector

**Files:**
- Create: `N/public/explorer/{detail,glyphs}.js`; extend `sample.js`, `main.js`, `api.js`, `explorer.css`
- Test: `N/test/explorer-sample.test.js`, `N/e2e/detail.spec.js`

**Interfaces:**
- Consumes: `getFont`, plus new `api.js` members `missingChars(id, text): Promise<string[]>` (calls `/glyphs?chars=`; missing = requested codepoints absent from the response), `licenseText(id): Promise<string|null>` (404 gives null), `downloadUrl(id, fmt: "bdf"|"otb"|"png-sprite-sheet"|"json"): string`, `previewUrl(id, text, opts): string`.
- Produces in `sample.js`: `SAMPLE_MAX = 200`; `normalizeSample(text: string, fallback: string): string` (trim to 200 code points, empty gives fallback); `uniqueCodepoints(text: string): string[]` (unique, whitespace removed, `U+XXXX` form); `missingList(text, availableCodepoints: Set<string>): string[]` (characters, in order, once each).
- Detail DOM contract: `[data-detail]`, `#sample` (textarea), `[data-missing]` (warning), `[data-coverage]` showing `N / 66`, `[data-editor-badge]`, `a[data-open-editor]` with href exactly `https://non.verbacorpus.org/upa/page-frames#font=<editorFontId>&fontSize=12`, `[data-license-text]`, `a[data-source]`, `a[data-download="bdf|otb|png|json"]`, `[data-not-found]`, `[data-generated-note]` with `a[data-open-original]` (href `?font=<derivedFrom>`) on generated records, and `a[data-open-generated]` (href `?font=<generatedVariant>`) on originals that have one. A selected font is the `?font=` value (alias ids are resolved by the API and the address is rewritten to the canonical `id`); closing detail removes `font` from the URL. The Nasinnia glyph inspector (hex rows, bit matrix, copy glyph API URL) moves into `glyphs.js` unchanged in behaviour and is shown inside detail for downloadable fonts.
- Metadata-only detail: notice (`metadataOnly`), source and licence links, no preview, no downloads (Review Focus 4). Unknown id: `[data-not-found]` shows `translate(lang, "notFound")` with the id as text and `#q` pre-filled with it (Review Focus 1).

- [ ] **Step 1: Write failing tests.** `explorer-sample.test.js`:
```js
test("normalizeSample falls back, trims and caps at 200 code points", () => {
  assert.equal(normalizeSample("   ", "Їжак"), "Їжак");
  assert.equal([...normalizeSample("😀".repeat(300), "x")].length, 200);
});
test("missingList reports each missing character once and ignores whitespace", () => {
  const have = new Set(["U+0041", "U+0020"]);
  assert.deepEqual(missingList("A Ж Ж 😀", have), ["Ж", "😀"]);
  assert.deepEqual(missingList("", have), []);
});
```
`detail.spec.js`:
```js
test("?font= with a canonical id opens the font with specimen, coverage and downloads", async ({ page }) => {
  await page.goto("/explorer?lang=en&font=texted-vga-8x16");
  await expect(page.locator("[data-detail]")).toContainText("VGA");
  await expect(page.locator("[data-coverage]")).toHaveText(/66 \/ 66/);
  await expect(page.locator("#sample")).toHaveValue("Їжак, ґанок і Україна");
  await expect(page.locator("[data-editor-badge]")).toBeVisible();
  await expect(page.locator("a[data-open-editor]")).toHaveAttribute("href", "https://non.verbacorpus.org/upa/page-frames#font=vga_8x16&fontSize=12");
  for (const f of ["bdf", "otb", "png", "json"]) await expect(page.locator(`a[data-download="${f}"]`)).toBeVisible();
  await expect(page.locator("[data-license-text]")).toContainText("Bundled bitmap font attribution");
});
test("a UPA alias opens the canonical font and rewrites the address", async ({ page }) => {
  await page.goto("/explorer?font=spleen_6x12"); await expect(page).toHaveURL(/font=texted-spleen-6x12/);
});
test("missing glyphs in the sample produce a warning", async ({ page }) => {
  await page.goto("/explorer?font=everexme-5x8"); await page.locator("#sample").fill("Їжак 😀");
  await expect(page.locator("[data-missing]")).toContainText("Ї"); await expect(page.locator("[data-missing]")).toContainText("😀");
  await expect(page.locator("[data-coverage]")).toHaveText(/0 \/ 66/);
});
test("BDF and OTB downloads deliver files", async ({ page }) => {
  await page.goto("/explorer?font=texted-vga-8x16");
  for (const f of ["bdf", "otb"]) { const [d] = await Promise.all([page.waitForEvent("download"), page.locator(`a[data-download="${f}"]`).click()]); expect(d.suggestedFilename()).toBe(`texted-vga-8x16.${f}`); }
});
test("a generated variant explains itself and links to its original, and back", async ({ page }) => {
  await page.goto("/explorer?font=acer-vga-8x8-ukgen");
  await expect(page.locator("[data-generated-note]")).toBeVisible();
  await page.locator("a[data-open-original]").click(); await expect(page).toHaveURL(/font=acer-vga-8x8(&|$)/);
  await page.locator("a[data-open-generated]").click(); await expect(page).toHaveURL(/font=acer-vga-8x8-ukgen/);
});
test("a non-editor raster font has no editor badge or link", async ({ page }) => {
  await page.goto("/explorer?font=everexme-5x8"); await expect(page.locator("[data-editor-badge], a[data-open-editor]")).toHaveCount(0);
});
test("metadata-only font shows a notice, source link and no downloads", async ({ page }) => {
  await page.goto("/explorer?font=hoard-acorn-bbc-bbc-master");
  await expect(page.locator("[data-detail]")).toContainText(/metadata|відомості/i);
  await expect(page.locator("a[data-source]")).toBeVisible(); await expect(page.locator("a[data-download]")).toHaveCount(0);
});
test("unknown, lab and hostile ids show not-found, escaped, with search pre-filled", async ({ page }) => {
  page.on("dialog", () => { throw new Error("script executed"); });
  for (const id of ["lab-cut-12", "<img src=x onerror=alert(1)>", "../..", "x".repeat(300)]) {
    await page.goto(`/explorer?font=${encodeURIComponent(id)}`);
    await expect(page.locator("[data-not-found]")).toBeVisible(); await expect(page.locator("#q")).toHaveValue(id);
  }
});
test("the glyph inspector shows exact rows for a clicked glyph", async ({ page }) => {
  await page.goto("/explorer?font=public-domain-8x8-demo"); await page.locator('[data-codepoint="U+0041"]').click();
  await expect(page.locator("[data-glyph-detail]")).toContainText("18"); 
});
```
- [ ] **Step 2: Run** `node --test test/explorer-sample.test.js` and `npx playwright test e2e/detail.spec.js`. Expected: FAIL.
- [ ] **Step 3: Implement** `sample.js`, `detail.js`, `glyphs.js` and the API members. Specimen = `<img>` of `previewUrl(..., scale=6)` re-requested 300 ms after typing (cancel stale), alt text translated. Detail keeps the list visible; closing returns focus to the card.
- [ ] **Step 4: Run** `npm test && npm run test:e2e`. Expected: PASS in Chromium and WebKit. Also run `node scripts/measure_first_render.mjs http://127.0.0.1:8791/explorer "[data-font-card]"` once and record the output ("after" baseline for Task 11).
- [ ] **Step 5: Commit** `feat(explorer): detail view with specimen, coverage, editor link, licence, downloads and not-found`.

### Task 9: Verba route to Nasinnia

**Files:**
- Create: `V/app/src/fonts-explorer.ts`, `V/app/test/fonts-explorer.test.ts`
- Modify: `V/app/src/index.ts:107` (call before `upaRequest`)

**Interfaces:**
- Produces:
```ts
export const FONTS_ASSET_MOUNT = '/fonts-explorer';
export async function fontsExplorerRequest(request: Request, service: Pick<Fetcher, 'fetch'> | undefined, local = false): Promise<Response | null>;
```
- Behaviour: handles GET and HEAD only, only when `hostDirection(host) === 'para' || local`, only when `service` is present (otherwise `null`, so `upaRequest` serves the UPA catalogue: the rollback path). Page: path matches `^/(en/)?fonts/?$` and goes to `https://fonts.internal/explorer` + the visitor's search with any `lang`/`embed` removed, then `&lang=uk|en&embed=verba` appended. Assets: `^/fonts-explorer/([A-Za-z0-9._-]+\.(?:js|css))$` goes to `/explorer/<file>` with the original search (`?v=`); any other `/fonts-explorer/...` is a 404 response. `/fonts/spectral.css`, `/fonts/<anything else>` and `/font-index.json` return `null`. If `service.fetch` throws: status 503 HTML (Ukrainian message, link to `non.verbacorpus.org`), `cache-control: no-store`; HEAD has an empty body. Nasinnia's status, headers (CSP, cache) and body pass through otherwise.
- `index.ts`: `const fonts = await fontsExplorerRequest(request, env.FONTS, env.VERBA_LOCAL_PREVIEW === '1'); if (fonts) return fonts;` immediately before `const upa = await upaRequest(...)`. The shell (`withSiteShell`) already treats `/fonts` and `/en/fonts` as alphabet pages (`site-shell.ts:~50`); no change there.

- [ ] **Step 1: Write failing tests** in `fonts-explorer.test.ts` (stub `service.fetch` records the `Request`):
```ts
it('sends /fonts to FONTS as /explorer?lang=uk&embed=verba and keeps the visitor query', async () => {
  const res = await fontsExplorerRequest(new Request('https://para.verbacorpus.org/fonts?font=cozette&q=%D0%B0'), stub);
  expect(seen.pathname).toBe('/explorer'); expect(seen.search).toBe('?font=cozette&q=%D0%B0&lang=uk&embed=verba');
});
it('maps /fonts/ to uk and /en/fonts to en', async () => { /* lang=uk and lang=en */ });
it('visitor-supplied lang and embed cannot override the route', async () => {
  await fontsExplorerRequest(new Request('https://para.verbacorpus.org/fonts?lang=en&embed=x'), stub);
  expect(seen.searchParams.getAll('lang')).toEqual(['uk']); expect(seen.searchParams.getAll('embed')).toEqual(['verba']);
});
it('maps /fonts-explorer/main.js?v=abc to /explorer/main.js?v=abc and rejects traversal', async () => {
  expect(seen.pathname + seen.search).toBe('/explorer/main.js?v=abc');
  expect((await fontsExplorerRequest(new Request('https://para.verbacorpus.org/fonts-explorer/..%2Fx.js'), stub))!.status).toBe(404);
});
it('leaves /fonts/spectral.css, /font-index.json, other hosts, POST and a missing binding alone', async () => {
  for (const [u, s] of [['https://para.verbacorpus.org/fonts/spectral.css', stub], ['https://para.verbacorpus.org/font-index.json', stub], ['https://verbacorpus.org/fonts', stub], ['https://para.verbacorpus.org/fonts', undefined]] as const)
    expect(await fontsExplorerRequest(new Request(u), s)).toBeNull();
  expect(await fontsExplorerRequest(new Request('https://para.verbacorpus.org/fonts', { method: 'POST' }), stub)).toBeNull();
});
it('answers 503 no-store when FONTS throws', async () => { /* status 503, cache-control no-store, HEAD body empty */ });
it('worker: /en/fonts is wrapped once by the shell and keeps relative links and CSP nonce', async () => {
  // stub returns '<html lang="en" data-nasinnia-explorer><head></head><body><main><a href="?family=PC">PC</a></main></body></html>' with a CSP header "script-src 'self'"
  const res = await worker.fetch(new Request('https://para.verbacorpus.org/en/fonts?font=cozette'), { FONTS: stub, ASSETS: ... } as any);
  const html = await res.text(); expect(html).toContain('data-verba-shell'); expect(html).toContain('data-verba-navigation');
  expect(html).toContain('href="?family=PC"'); expect(html.match(/<footer\b/g)).toHaveLength(1); expect(html).not.toContain('data-theme-toggle');
  expect(res.headers.get('content-security-policy')).toMatch(/script-src 'self' 'nonce-[0-9a-f]{32}'/);
});
it('worker: without FONTS the UPA catalogue still serves /fonts', async () => { /* UPA stub receives /fonts */ });
it('the shell navigation and footer carry no inline style attributes (explorer CSP is style-src self)', () => {
  expect(siteNavigation(new URL('https://para.verbacorpus.org/fonts'))).not.toMatch(/\sstyle=/);
  expect(siteFooter(new URL('https://para.verbacorpus.org/fonts'))).not.toMatch(/\sstyle=/);
});
```
- [ ] **Step 2: Run** `cd ~/github/verbacorpus/app && npx vitest run test/fonts-explorer.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `fontsExplorerRequest` and the `index.ts` call. If the last test finds inline styles in the shell, report it to Dmytro rather than loosening the explorer CSP.
- [ ] **Step 4: Run** `npx vitest run && npm run typecheck`. Expected: PASS, including the existing `?font=` redirects in `test/site-addresses.test.ts` and `test/upa.test.ts` unchanged.
- [ ] **Step 5: Commit** `feat(para): serve /fonts and /en/fonts from the Nasinnia explorer, UPA as fallback`.

### Task 10: Verba release job checks

**Files:**
- Modify: `V/.github/workflows/ci.yml` (inside the step "Verify canonical sites, editor and API", after the `letters-lab` curl at about line 163)

**Interfaces:**
- Consumes: Nasinnia live at `https://nasinnia.miwaniza.workers.dev` with `/v1/health`; marker attribute `data-nasinnia-explorer` (Task 5) and `data-verba-shell` (shell).

- [ ] **Step 1: Add the checks** as a new step "Verify para.verba/fonts is served by Nasinnia" right after that step:
```bash
if ! curl --fail --silent --retry 3 --retry-all-errors https://nasinnia.miwaniza.workers.dev/v1/health > /dev/null; then
  echo "::error::Nasinnia (nasinnia.miwaniza.workers.dev) is down or degraded; para.verbacorpus.org/fonts is served from it. The Verba deploy itself succeeded."
  exit 1
fi
for path in /fonts /en/fonts '/fonts?font=texted-vga-8x16' '/fonts?font=cozette' '/en/fonts?font=spleen_6x12'; do
  body=$(curl --fail --silent --show-error --retry 5 --retry-all-errors "https://para.verbacorpus.org$path") || { echo "::error::para.verbacorpus.org$path failed"; exit 1; }
  for marker in data-nasinnia-explorer data-verba-shell; do
    printf '%s' "$body" | grep -q "$marker" || { echo "::error::para.verbacorpus.org$path lacks $marker (explorer or shell missing)"; exit 1; }
  done
done
curl --fail --silent --show-error https://nasinnia.miwaniza.workers.dev/v1/fonts/cozette | grep -q '"editorFontId"' || { echo "::error::Nasinnia detail lacks editorFontId (catalog:sync not run?)"; exit 1; }
curl --fail --silent --show-error --head 'https://para.verbacorpus.org/fonts/spectral.css' > /dev/null
```
- [ ] **Step 2: Validate** the YAML: `cd ~/github/verbacorpus && python3 -c "import yaml,sys;yaml.safe_load(open('.github/workflows/ci.yml'))"` (or `actionlint` if installed). Expected: no error. Dry-run the bash against the current live site to see the expected failure text for the missing marker.
- [ ] **Step 3: Commit** `ci: verify para.verba/fonts and the Nasinnia dependency after publish`.

### Task 11: Release gate A, Nasinnia (needs Dmytro's explicit "yes")

**Files:** none new; this task only runs commands after approval.

- [ ] **Step 1: Pre-flight evidence.** In `~/github/nasinnia` on `feat/para-fonts-explorer`: `node --test`, `npm run test:e2e`, `npm run deploy:dry-run`, `npm run validate`, `node scripts/derive_fields.mjs` and `node scripts/compare_with_upa.mjs`. Expected: all green; keep the compare output.
- [ ] **Step 2: Ask Dmytro** (AskUserQuestion with concrete options) with the evidence: test counts, the generated-variant count (299 from the UPA build) and the coverage-versus-UPA report from Task 2, `catalog:sync` now carrying 299 extra records, and the "before" timing from `node scripts/measure_first_render.mjs https://para.verbacorpus.org/fonts ".font-browser-card"`. Wait for an explicit "yes". No yes means stop.
- [ ] **Step 3: After "yes":** merge the branch to `main` (fast-forward), `git push`, then `npm run catalog:sync` (about 15 minutes, mutates D1 and R2), then `npx wrangler deploy`.
- [ ] **Step 4: Live check on the own address:** `curl -s https://nasinnia.miwaniza.workers.dev/v1/fonts/cozette | grep editorFontId`; `curl -sI 'https://nasinnia.miwaniza.workers.dev/v1/fonts/texted-vga-8x16/download?format=otb'` returns 200; open `/explorer?font=texted-vga-8x16` in a browser and click through list, detail, BDF and OTB. Expected: all as in the e2e specs. Rollback: previous Worker version in the Cloudflare dashboard (`wrangler rollback`).
- [ ] **Step 5: Report** to Dmytro what is live. No commit.

### Task 12: Release gate B, Verba (merge = production deploy, needs Dmytro's explicit "yes")

**Files:** none new.

- [ ] **Step 1: Pre-flight.** `cd ~/github/verbacorpus/app && npx vitest run && npm run typecheck`; confirm Task 11 is done (`curl -s https://nasinnia.miwaniza.workers.dev/v1/fonts/cozette` shows `editorFontId`). Run the UPA integration suite against a local Verba without `FONTS` to confirm the rollback path: `cd ~/github/upa-archive && pnpm test:verba` (expected green: nine catalogue and shell checks at `integration.e2e.ts:559,598,835,861,895,907,935` still pass on the UPA page).
- [ ] **Step 2: Open the PR** from `feat/para-fonts-nasinnia-explorer` to `main`, body in English with the Verba test evidence and the Nasinnia live-check results, ending with the attribution lines from the system-reminder.
- [ ] **Step 3: Ask Dmytro** for an explicit "yes" to merge. Without it, stop with the PR open.
- [ ] **Step 4: After "yes":** merge (this deploys). Watch the release job: the new step from Task 10 must pass.
- [ ] **Step 5: Live check:** `https://para.verbacorpus.org/fonts`, `/en/fonts`, and `?font=` for a canonical id (`texted-vga-8x16`), an alias (`spleen_6x12`), a metadata-only id (`hoard-acorn-bbc-bbc-master`) and `lab-cut-12` (not found, search pre-filled). Check menu, theme, UK/EN switch and footer appear once, `/fonts/spectral.css` still 200, `/font-index.json` still served by UPA. Measure `node ~/github/nasinnia/scripts/measure_first_render.mjs https://para.verbacorpus.org/fonts "[data-font-card]"` and compare with the "before" number from Task 11. Expected: first render not slower, first list response at most 50 KB.
- [ ] **Step 6: Rollback if anything fails:** revert the route (remove the `fontsExplorerRequest` call) via a revert PR, again after Dmytro's yes; the UPA catalogue code is intact.

---

## Self-review notes

- Spec coverage: generated variants, data and API (5.1) Tasks 1-4; explorer modes, state, marking, detail, weight, data source, accessibility (5.2) Tasks 5-8 (skip link and `aria-live`: `#count` is `aria-live="polite"`, skip link in the Task 5 markup); Verba route and fallback (5.3) Task 9; tests (5.4) Tasks 1-10, UPA integration kept green in Task 12; deployment (5.5) Tasks 11-12 (`catalog:sync` carries the generated records). Not-goals respected (no UPA code removal, no `lab-*`).
- Type consistency checked: `withDerived`, `annotateCatalog`, `editorFontIdFor`, `ukrainianCoverage` (Task 2) are the only names later tasks use; `libraryAvailability`, `generatedVariant`, `derivedFrom`, `generated` appear identically in API, explorer DOM contracts and tests.
- Builder calls are recorded in spec §7 (field name `libraryAvailability`, `/v1/families`, `/v1/fonts/{id}/license`, 503 on a `FONTS` throw, OTB parity for glyph tables only, `ukrainian: null` for metadata-only, show-more pagination).
