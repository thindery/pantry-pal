import { describe, expect, it } from "vitest";
import { isValidAccountZipInput, normalizeAccountZip } from "@/services/profile";

describe("account ZIP validation", () => {
  it("accepts a 5-digit ZIP or a blank value", () => {
    expect(isValidAccountZipInput("65802")).toBe(true);
    expect(isValidAccountZipInput("")).toBe(true);
    expect(isValidAccountZipInput("   ")).toBe(true);
    expect(isValidAccountZipInput("6580")).toBe(false);
    expect(isValidAccountZipInput("658021")).toBe(false);
    expect(isValidAccountZipInput("abcde")).toBe(false);
  });

  it("normalizes to five digits or null", () => {
    expect(normalizeAccountZip("65802")).toBe("65802");
    expect(normalizeAccountZip("65802-1234")).toBe("65802");
    expect(normalizeAccountZip("")).toBeNull();
    expect(normalizeAccountZip("12")).toBeNull();
  });
});
