# Changelog

All notable changes to the verba Ukrainian proverbs corpus are documented here.
This project adheres to semantic versioning for datasets (MAJOR = schema/breaking,
MINOR = new source or significant additions, PATCH = corrections).

## [1.0.4] - 2026-11-26

Hook extraction for card highlighting (no schema or count change; 48,787 entries).

- Added `hook` and `hook_source` columns to corpus exports (CSV, JSON, proverbs.json).
- 48,786 non-empty hooks: 48,647 proposed by Gemini models through the Developer API (`hook_source: "model"`; the run ended on Gemini 3.1 Flash-Lite after Gemini 4 Hydrogen and Gemini 3.5 Flash-Lite answered with HTTP 503) and 139 produced by fallback rules (`hook_source: "rule"`); one further rule-based hook is empty, where no valid fragment matched the constraints.
- Hook validation: verbatim substring of `text`, 1–4 words, whole-word boundaries, no trailing dot. In the committed data one hook is a substring but not a whole-word one, and 10 hooks end with a dot or comma.
- Card renderer supports 8 visual styles (`base`, `color`, `big`, `shadowS`, `shadowD`, `stitch`, `invert`, `marker`) and 5 alignments (`left`, `center`, `right`, `stairR`, `stairL`) with hook highlighting.
- Gateway forwards `style`, `align`, `hook` params; deterministic style/align for seeded random cards.

## [1.0.3] - 2026-11-26

Punctuation cleanup (no schema or count change; 48,787 entries).

- Collapsed double hyphens (`--` / `--word`) into canonical spaced hyphen (` - `) across ~1,908 `text` and ~1,213 `modern_text` entries.
- Stripped stray spaces before punctuation (`,`, `;`, `:`, `!`, `?`, single `.`) and trailing duplicate end punctuation (`. :`, `. .`, `! !`), preserving ellipses (`...`, `!..`, `?..`).
- Fixed typo double dots (`..`) and missing spaces after commas, and replaced trailing commas at the end of entries with `.`.

## [1.0.2] - 2026-06-24

- Proper bibliographic references for all 5 sources: generated `references.bib` BibTeX + `references.csl.json` CSL-JSON + rendered citations.
- About «Джерела» is now a bibliography with BibTeX/CSL-JSON downloads.
- Full source citations on the `/p/:id` detail page, DATACARD, croissant `isBasedOn`, and CITATION.cff `references:`.
- Verified ISBN 978-966-02-5147-2 for the Mlodzynskyi 2009 reprint.

## [1.0.1] — 2026-06-24

Text-quality cleanup (no schema or count change; 48,787 entries).

- Fixed ~150 entries that began with OCR junk (stray punctuation, list-numbers, leading dashes) — stripped and recapitalized (e.g. `' По парі…` → `По парі…`).
- Repaired 70 mixed-script (homoglyph) entries where Latin/Greek letters were OCR'd for Cyrillic (e.g. `He варт` → `Не варт`, `Τοто` → `Тото`); archaic word forms preserved.
- Rescued 6 severely garbled entries (conservative, non-fabricating).
- **Canonicalized all text to plain ASCII punctuation** (straight quotes, ASCII apostrophe, hyphen, `...`) for code-friendly exports; the website/cards render Ukrainian typography (« » «—» ’ …) via a display layer.

## [1.0.0] — 2026-06-24

Initial public release.

- **48,787** proverbs and adages from **5 sources**: Франко 1901 (30,906),
  Номис 1864 (9,785), Бобкова (5,613), Ількевич 1841 (2,702), Млодзинський 2009 (2,261).
- Every entry enriched with a modern-spelling rendering (`modern_text`) and 1–3 of 27
  thematic categories; **30,532** carry scholarly explanations.
- Non-destructive variant linking across sources; 10-column schema.
- Distributed as CSV, JSON, JSONL, XML; live at https://verbacorpus.org with a
  multi-format REST API and semantic search.
- **Known limitations:** Nomis 1864 is best-effort OCR (~75–80% character fidelity);
  category tags ~85% acceptable; `modern_text` ~95% acceptable. Enrichment is LLM-generated.
