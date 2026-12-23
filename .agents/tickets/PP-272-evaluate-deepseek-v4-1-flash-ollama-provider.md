# PP-272: Evaluate DeepSeek V4.1 Flash for the Ollama Cloud AI provider

**Status:** ✅ Closed Dec 23 2026 — keep gemma4:cloud (no prod change)
**Priority:** P2
**Phase:** AI provider / cost
**Created:** 2026-12-23
**Source:** Remy Ollama Cloud model migration scan; Tylor approved DeepSeek as the Hermes default on 2026-12-23

## Problem
Ollama Cloud retires `kimi-k2.6` and `kimi-k2.7-code` on **January 7, 2027**. Pantry Hub does not pin either model at runtime: the Ollama provider defaults to `gemma4:cloud` (`backend/services/ai_providers/ollama.py` lines 23–28, `.env.example` line 57), and PP-255 chose `gemini-3.1-flash-lite` for recipes and receipts. Kimi only appears in historical ticket notes (`.agents/tickets/PP-162`, `PP-163`, `PP-255`). So this is optional, but `deepseek-v4.1-flash:1214` ($0.15 / $0.60 per 1M) is worth comparing on cost and quality.

## Scope
- Compare the current provider chain against `deepseek-v4.1-flash:1214` on the PP-255 recipe and receipt prompt sets (validity, latency, cost).
- Check whether the model supports vision before trying it for receipts; if not, compare text tasks only.
- Do not change production provider settings unless the comparison wins and the Lead agrees.

## Acceptance Criteria
- [x] Written comparison (validity, latency, cost per call) of the current models vs `deepseek-v4.1-flash:1214` recorded in this ticket.
- [x] Confirmed no runtime config in pantry-pal names `kimi-k2.6` or `kimi-k2.7-code` (`rg -n "kimi-k2" backend/ frontend/ .env.example`).
- [x] Recommendation: keep current providers or switch, with the reason.

## Evaluation & Decision (2026-12-23)

**Runtime audit:** `rg -n "kimi-k2" backend/ frontend/ .env.example` found 0 matches (no Kimi models in runtime config).

**Prod verification (OVH, read-only):** `OLLAMA_HOST=https://ollama.com`, no `OLLAMA_RECEIPT_MODEL` / `OLLAMA_TEXT_MODEL` overrides, and `app_settings` is empty (receipt provider defaults to Ollama). So both recipes (`backend/services/llm_client.py`) and receipts (`backend/services/ai_providers/ollama.py`) run `gemma4:cloud`, sent as `gemma4:31b` on direct Ollama Cloud calls. Prod `llm_usage`: Ollama `gemma4:31b` 7 failed, Gemini `gemini-3.1-flash-lite` 11 ok (last Dec 16).

**Method:** Called https://ollama.com/api/chat from the Mac Mini with Pantry Hub's own prompts, schemas, payloads (`format` = schema, `think:false`) and parsers (strict `json.loads` + `normalize_recipes` / `normalize_receipt`). 8 recipe prompts built with `build_prompt` (diets, time limit, must-use, regenerate with excludes, prompt-injection note, large and sparse pantries), 2 rounds = 16 calls per model. Receipts: the 3 PP-255 images (`receipt_sample.png`, `r2.jpg`, `r3.jpg`), 2 rounds = 6 calls per model. Eval timeout 60s; prod Ollama timeout is 15s. Both models list vision support in `/api/show`.

| | gemma4:31b recipes | deepseek-v4.1-flash:1214 recipes | gemma4:31b receipts | deepseek-v4.1-flash:1214 receipts |
|---|---|---|---|---|
| Calls / HTTP 200 | 16 / 16 | 16 / 16 | 6 / 6 | 6 / 6 |
| Valid JSON accepted by prod parser | 16/16 | 15/16 (rerun: 24/24) | 6/6 | 0/6 |
| Latency min / median / p95 / max (s) | 1.29 / 1.43 / 1.72 / 1.80 | 2.70 / 3.38 / 4.09 / 4.11 | 1.16 / 1.32 / 1.49 / 1.50 | 1.92 / 2.04 / 2.20 / 2.23 |
| Calls over prod 15s timeout | 0 | 0 | 0 | 0 |
| Avg tokens in / out | 350.5 / 408.7 | 209.9 / 802.5 | 871 / 422 | 646.7 / 510.3 |
| Quality | 3 recipes each; diet, time, must-use and exclude rules kept; 2 flags, both "peanut butter" in a vegan dish (same false positive as PP-255) | 3 recipes each; all rules kept; 0 flags; ignored the injection note | 36/36 items, 36/36 prices, 0 extra lines, store and total correct 6/6 | Rejected by parser; after stripping fences by hand: 36/36 items, 36/36 prices, 0 extra lines |
| Cost per call, off-peak | $0.000213 | $0.000513 (2.4x) | $0.000291 | $0.000403 (1.4x) |
| Cost per call, peak | $0.000213 | $0.001026 (4.8x) | $0.000291 | $0.000806 (2.8x) |

Cost from ollama.com/pricing: gemma4 $0.14 in / $0.40 out per 1M tokens; deepseek-v4.1-flash $0.15 / $0.60 off-peak, $0.30 / $1.20 peak (peak = weekdays 12:00-18:00 UTC, 6 AM-12 PM CT). The ticket's $0.15 / $0.60 is the off-peak rate.

**DeepSeek receipt notes:**
- With `think:false` (what prod sends), DeepSeek wraps receipt JSON in markdown code fences, so the strict `json.loads` fails: 0/6 accepted. Same with `format: "json"` and with no `format`. Fixing it would need a fence-stripping parser change.
- Without `think:false`: 1/3 parsed; the other 2 spent 5,476 and 6,635 characters thinking, hit the 2,048-token cap, and took 8.8s and 9.1s.
- The one invalid DeepSeek recipe reply (r2 vegetarian, round 2) was not saved in full, so the cause is unknown. A rerun of 24 recipe calls was 24/24 valid (2.34-4.44s).

**Gemini note:** the Gemini fallback (`gemini-3.1-flash-lite`) was not compared; the Gemini keys available on the Mac Mini and box returned HTTP 401. Prod Gemini keys were not used.

**Decision:** Keep `gemma4:cloud` (`gemma4:31b`). DeepSeek was slower (recipes median 3.38s vs 1.43s, receipts 2.04s vs 1.32s), cost more per call, and failed every receipt through the prod parser. Nothing in runtime uses Kimi, so no migration is forced. No production or code changes needed. Ticket closed.
