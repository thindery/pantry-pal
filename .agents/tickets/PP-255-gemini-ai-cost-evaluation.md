# PP-255: Evaluate moving Pantry Hub AI onto Gemini (Google AI Pro / AI Studio)

Priority: P2. Status: investigation only (Tylor 2026-11-29 4:28 AM CT: "No switching things yet. Just investigating."). No code, env or config changed.

## Current AI calls
- AI recipe builder (`backend/services/ai_recipe_builder.py` -> `llm_client.py`): Ollama Cloud `gemma4:31b` first (`OLLAMA_API_KEY`, `OLLAMA_HOST=https://ollama.com`), then Gemini `gemini-3.1-flash-lite` (`GEMINI_API_KEY`). Order is hard-coded (`PROVIDERS`), not the admin setting.
- Receipt AI (`backend/services/ai_providers/`, `AI_RECEIPT_SCAN_ENABLED=1`): admin-selectable provider, default Ollama, Gemini fallback, then pytesseract.
- Prod env has `GEMINI_API_KEY` and `OLLAMA_API_KEY` set, plus an unused leftover `NEXT_PUBLIC_GEMINI_API_KEY` (no code references it; recommend removing with Tylor's ok).

## Real usage (prod `llm_usage`, all time)
- 14 recipe-builder calls, Nov 25-27: 9 ok on `gemini-3.1-flash-lite` (12,023 in / 5,982 out tokens; ~1,336 in / ~665 out per call), 5 failed on Ollama.
- Ollama Cloud returns 429 "reached your weekly usage limit" on the account, so every call already lands on Gemini.

## Current cost
- Gemini key is on the API **Free tier** (429 quota ids on paid-only models all end in `-FreeTier`). Ollama is the free/plan allowance. Real spend: **$0**.
- Paid-tier equivalent per call: 3.1 Flash-Lite ~$0.0013; 3.5 Flash-Lite ~$0.0021; Gemini 4 Neon ~$0.014 ($3/$15 per 1M, paid only).
- Free tier: Google may use prompts to improve its products. Recipe prompts carry pantry item names only (no PII); receipt photos go to the same key when Ollama fails.

## What Google AI Pro covers (aistudio.google.com/docs/google-ai-plans, pricing page)
- Higher daily quota and Gemini 4 Neon inside the AI Studio UI only (Playground/Build).
- $10/month Google Cloud credits usable on a **paid** Gemini API key. Needs a Cloud Billing account with a $5 minimum prepay to activate. That is spending, so it needs Tylor's yes.
- The API free tier does not include `gemini-4-neon`. It is paid-only, and calls 429 today.

## Quality test (2026-11-29, 8 real builder prompts, synthetic pantries)
| Model | Valid JSON | Avg latency | Notes |
|---|---|---|---|
| ollama gemma4:31b | 0/8 | n/a | weekly cap 429 |
| gemini-3.1-flash-lite (current) | 6/8 | 3.6s | 1x 503, 1x 60s timeout |
| gemini-3.5-flash-lite | 8/8 | 3.7s | best; good titles, 4-6 steps |
| gemini-3.8-flash | 0/8 | n/a | 503/timeouts (free tier overloaded) |
| gemini-4-hydrogen | 2/8 | 11.2s | 503s, 1 bad JSON, 1 429 |
| gemini-4-neon | 0/8 | n/a | 429, paid tier only |
| gemma-4-31b-it (Gemini API) | 0/8 | n/a | 503s |

## Switch options (not done)
- A (env only, ~5 min): add `GEMINI_TEXT_MODEL=gemini-3.5-flash-lite` to `.env.prod` and restart the backend. Still $0 on the free tier.
- B (small code ticket, ~1 hr): make the recipe builder honor the admin provider setting (Gemini first) and skip Ollama while it's capped.
- C (paid key using the AI Pro credits): Tylor sets up billing ($5 prepay) and claims the credits. We swap in the paid key under the same `GEMINI_API_KEY` name. Data is no longer used for training. $10 covers ~4,700 calls on 3.5 Flash-Lite or ~700 on Neon each month. No code change.

## Update 2026-11-29 4:43 AM CT: credits check (read-only)
- gcloud (thindery@gmail.com): billing account `01608F-5A4FDA-6C3725` "My Billing Account 1" is open. Linked, billed projects: `gen-lang-client-0485070379` (OpenClaw, has "OpenClaw Key" restricted to the Gemini API), `peak-collective`, `staffing-plus-352316`, `viralss`.
- The prod `GEMINI_API_KEY` belongs to project 852337371556 = `gen-lang-client-0502314230` "Pantry Pal". Billing is **not** enabled there, so it is free tier. A probe today: `gemini-4-neon` -> 429 `-FreeTier` quotas; `gemini-3.5-flash-lite` -> 200.
- I couldn't check the credit balance, because gcloud doesn't show promotional credits. Check it at https://console.cloud.google.com/billing/01608F-5A4FDA-6C3725/credits or https://aistudio.google.com/billing.

## Plan (not implemented; Tylor wants free tier first, credits second)
1. Text order: Gemini free key (`GEMINI_API_KEY`, unbilled Pantry Pal project), then Gemini paid key (`GEMINI_API_KEY_PAID`, only on 429/quota/503/timeout), then Ollama last (or drop it; it's weekly-capped).
2. Model: `gemini-3.5-flash-lite` on both keys (`GEMINI_TEXT_MODEL` / `GEMINI_RECEIPT_MODEL`). It passed 8/8 in the test, and 3.1 Flash-Lite passed 6/8.
3. Keys: free vs paid is set per Cloud project billing, so the two keys must live in different projects. Keep the free key in the unbilled Pantry Pal project. The paid key comes from a project linked to `01608F-5A4FDA-6C3725` (a dedicated "Pantry Hub Paid" project is best, rather than reusing OpenClaw's key, so spend stays separate). Set a project spend cap, e.g. $5/month, in AI Studio.
4. Receipts: recommend sending them to the **paid key only**. Receipt photos can show store, location and card digits, and the free tier lets Google use the content. Fallback: paid Gemini, then pytesseract. Recipe text (pantry item names only, no PII) can stay free-first.
5. Code (~2-3 h, one ticket): add `GEMINI_API_KEY_PAID` support in `ai_providers/gemini.py` + `llm_client.py` (key choice per call); provider order free -> paid -> ollama for text; receipt path paid-only; `ai_guard` metering records which key tier (`gemini_free` / `gemini_paid`); tests for 429 -> paid fallback and no paid call on success. The env change is adding `GEMINI_API_KEY_PAID` plus the model vars.

## Expected cost at current volume
- Text: 14 calls in about 3 days (Nov 25-27) is about 140/month. Average is 1,336 in + 665 out tokens. On 3.5 Flash-Lite paid ($0.30 / $2.50 per 1M) that's about $0.0021/call, or about $0.29/month if every call were paid. With free first, real spend is about $0, since paid only covers overflow. All of this sits inside the $10/month credits.
- Receipts: volume unknown. Receipt scans aren't metered in `llm_usage`, and there are 0 `ai_receipt` log lines since the backend restart (Nov 28, 3:06 PM CT). The estimate is about $0.0017/receipt on 3.5 Flash-Lite (~1,300 image+prompt tokens + ~500 out; not measured). 100 receipts/month is about $0.17, covered by credits.

## GO: implementation spec (Tylor 2026-11-29 4:50 AM CT: "use free for everything and switch to paid when usage is up on free ... we would need 2 keys")
Status: P1. In progress.

### Behavior
- New provider id `gemini_paid` (constant `PROVIDER_GEMINI_PAID` in `ai_providers/base.py`). It is the same Gemini API and model, but the key comes from env `GEMINI_API_KEY_PAID`. `gemini` keeps using `GEMINI_API_KEY` (the free, unbilled project).
- `PROVIDERS = ("gemini", "gemini_paid", "ollama")` is the fallback order for ALL AI calls: the recipe builder (`llm_client` + `ai_recipe_builder`) and receipt AI (`ai_providers/__init__.py`). Receipts keep the existing pytesseract fallback after all providers fail.
- `DEFAULT_PROVIDER = "gemini"`. The admin-selectable receipt provider stays limited to `("gemini", "ollama")` via a new `SELECTABLE_PROVIDERS` used by `app_settings` and the admin router `options`. `provider_order(selected)` = selected first, then the rest of `PROVIDERS` in order.
- `DEFAULT_MODEL` for Gemini becomes `gemini-3.5-flash-lite`. The paid key uses the same model resolution (`GEMINI_TEXT_MODEL` / `GEMINI_RECEIPT_MODEL` env, else the default).
- The paid key is only called when the free key fails (429/402/quota = cap, 503, timeout, error, bad JSON). Existing per-provider cap cooldown applies separately to `gemini` and `gemini_paid`. A success on the free key must never call the paid key.
- `llm_usage.provider` records `gemini` vs `gemini_paid` (already happens via the provider id; no schema change). `provider_status()` adds `geminiPaidConfigured` (boolean).
- Keys only in headers (`x-goog-api-key`), never in logs, URLs, exceptions or responses.

### Allowed paths
`backend/services/ai_providers/base.py`, `backend/services/ai_providers/gemini.py`, `backend/services/ai_providers/__init__.py`, `backend/services/llm_client.py`, `backend/services/ai_recipe_builder.py`, `backend/services/app_settings.py`, `backend/routers/admin.py` (options line only), `backend/tests/test_ai_receipt_providers.py`, `backend/tests/test_ai_recipe_builder.py`, `.env.example` / `backend/.env.example` (if one exists: add `GEMINI_API_KEY_PAID=` with an empty value).

### Rules
No new dependencies. No commits, pushes, or secrets. Don't touch other files. Don't print env values.

### Tests (must pass: `pytest backend/tests/test_ai_receipt_providers.py backend/tests/test_ai_recipe_builder.py`)
- Free ok means no paid or ollama call.
- Free 429 means a paid call, ok, and the usage row provider=`gemini_paid`.
- Free 503/timeout means paid.
- Free and paid fail means ollama.
- Paid key not configured means skip to ollama.
- Receipts: free, then paid, then ollama, then None (pytesseract).
- Admin options = selectable only.
- Default model `gemini-3.5-flash-lite`.

### Order correction (Tylor 2026-11-29 5:02 AM CT: "ollama, then free Gemini, then paid gemini")
- `PROVIDERS = ("ollama", "gemini", "gemini_paid")`, `DEFAULT_PROVIDER = "ollama"`, `SELECTABLE_PROVIDERS = ("ollama", "gemini")`. `provider_order(selected)` = selected, then the rest of `PROVIDERS` in order. With the default that's ollama -> gemini -> gemini_paid -> (receipts) pytesseract.
- Ollama fails over fast:
  - Ollama calls (text and receipt) use timeout `AI_OLLAMA_TIMEOUT_SECONDS` (default 15, min 1), capped at the general timeout.
  - After an Ollama cap (429/402/quota, e.g. the weekly limit), skip Ollama for `AI_OLLAMA_CAP_COOLDOWN_SECONDS` (default 3600). Other providers keep `AI_CAP_COOLDOWN_SECONDS` (600).
  - Apply this in both `llm_client.mark_capped` and the receipt `_capped_until`.
- Ollama model stays env-configurable (`OLLAMA_TEXT_MODEL`, `OLLAMA_RECEIPT_MODEL`); the default stays `gemma4:cloud` -> `gemma4:31b` (valid on the account's cloud list).
- Tests live in `tests/` (`backend/tests` is NOT a real dir; don't create symlinks).

### Model choice (Tylor 5:01 AM CT: "cost effective models ... as best as we can")
- `gemini-2.5-flash-lite` (cheapest at $0.10/$0.40) returns 404 for these keys.
- Receipts: 3 receipt images (`tests/fixtures/receipt_sample.png` + 2 synthetic, one rotated/noisy with abbreviations, savings and card lines).
  - `gemini-3.1-flash-lite`: 18/18 items and 18/18 prices, cleaner names.
  - `gemini-3.5-flash-lite`: 18/18 and 18/18.
  - Both returned 0 extra lines.
- Recipes rerun (8 prompts): `gemini-3.1-flash-lite` 8/8 valid, 1.3-5.2s. The 1 rule flag was a test false positive ("peanut butter" in a vegan dish), same as 3.5.
- Chosen: **`gemini-3.1-flash-lite` for recipes and receipts on both keys** ($0.25 in / $1.50 out per 1M). It's about 37% cheaper per recipe call than 3.5 Flash-Lite at equal quality. Code default plus `GEMINI_TEXT_MODEL` / `GEMINI_RECEIPT_MODEL` in prod env. No Neon or Pro anywhere.
- Ollama: `gemma4:31b` is valid on the account (listed by `/api/tags`; `kimi-k2.6` is also listed). Quality comparison wasn't possible: the account is at its weekly limit (429 "you (thindery) have reached your weekly usage limit"). The limit is account-wide and shared with Hermes (`ollama-cloud` provider, kimi-k2.7-code), opencode and the FlowRuns llm-proxy on the Mini. Pantry Hub made only 5 Ollama attempts ever.


## Shipped
- ✅ Live Nov 29, ~5:30 AM CT, build `96efd89` ([#184](https://github.com/thindery/pantry-pal/pull/184)). CI green. Local: 685 passed, 63 skipped.
- Prod env names: `GEMINI_API_KEY` (replaced with Tylor's new free key), `GEMINI_API_KEY_PAID` (new), `GEMINI_TEXT_MODEL` / `GEMINI_RECEIPT_MODEL` = `gemini-3.1-flash-lite`. `NEXT_PUBLIC_GEMINI_API_KEY` left in place.
- Live check in the prod container: Ollama 429 in 0.2s, then a 1h skip; free Gemini returned 3 recipes in 4.8s; a direct paid-key call returned 3 recipes; receipt chain went Ollama 429 -> free Gemini, 6/6 items.
