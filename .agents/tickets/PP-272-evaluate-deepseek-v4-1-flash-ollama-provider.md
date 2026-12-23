# PP-272: Evaluate DeepSeek V4.1 Flash for the Ollama Cloud AI provider

**Status:** Open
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
- [ ] Written comparison (validity, latency, cost per call) of the current models vs `deepseek-v4.1-flash:1214` recorded in this ticket.
- [ ] Confirmed no runtime config in pantry-pal names `kimi-k2.6` or `kimi-k2.7-code` (`rg -n "kimi-k2" backend/ frontend/ .env.example`).
- [ ] Recommendation: keep current providers or switch, with the reason.
