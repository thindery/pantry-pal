import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import type { BrowserContext } from "@playwright/test";
import { encode } from "next-auth/jwt";

/**
 * PP-150: a signed-in browser for the local harness without Google OAuth.
 *
 * The harness server gets a throwaway AUTH_SECRET derived here (never a real
 * one), and tests mint a matching Auth.js JWT session cookie. Only for the
 * local production build on 127.0.0.1 — playwright.config.ts refuses to aim
 * at production.
 */
export function e2eAuthSecret(): string {
  return process.env.E2E_AUTH_SECRET || createHash("sha256").update("pantry-hub-local-e2e-harness").digest("hex");
}

/** Optional local overrides (mode 600, outside git): ~/.config/pantry-pal/e2e.env */
function readE2eEnvFile(): Record<string, string> {
  const file = path.join(os.homedir(), ".config", "pantry-pal", "e2e.env");
  try {
    const text = fs.readFileSync(file, "utf8");
    const out: Record<string, string> = {};
    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#") || !line.includes("=")) continue;
      const idx = line.indexOf("=");
      out[line.slice(0, idx).trim()] = line.slice(idx + 1).trim().replace(/^['"]|['"]$/g, "");
    }
    return out;
  } catch {
    return {};
  }
}

export const E2E_STORAGE_STATE = path.resolve(__dirname, "..", ".auth", "user.json");

export const E2E_USER = {
  id: "e2e-user-0001",
  email: "e2e-user@example.test",
  name: "E2E Tester",
};

/** PP-275: optional E2E_USER_EMAIL override from env or ~/.config/pantry-pal/e2e.env. */
export function e2eUserEmail(): string {
  const fromEnv = process.env.E2E_USER_EMAIL?.trim();
  if (fromEnv) return fromEnv;
  const fromFile = readE2eEnvFile().E2E_USER_EMAIL?.trim();
  return fromFile || E2E_USER.email;
}

/** True when E2E_BASE_URL points at the production domain. */
export function isProductionBaseUrl(baseURL?: string): boolean {
  const raw = baseURL || process.env.E2E_BASE_URL;
  if (!raw) return false;
  try {
    const hostname = new URL(raw).hostname.toLowerCase();
    return hostname === "mypantryhub.com" || hostname.endsWith(".mypantryhub.com");
  } catch {
    return false;
  }
}

const COOKIE_NAME = "authjs.session-token"; // http://127.0.0.1 (no __Secure- prefix)

export async function signInAsTestUser(context: BrowserContext, baseURL: string): Promise<void> {
  const email = e2eUserEmail();
  const token = await encode({
    token: { sub: E2E_USER.id, id: E2E_USER.id, email, name: E2E_USER.name },
    secret: e2eAuthSecret(),
    salt: COOKIE_NAME,
    maxAge: 60 * 60,
  });
  const url = new URL(baseURL);
  await context.addCookies([
    { name: COOKIE_NAME, value: token, domain: url.hostname, path: "/", httpOnly: true, sameSite: "Lax" },
  ]);
}
