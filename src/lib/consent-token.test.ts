import { describe, expect, it } from "vitest";
import { isUnder13 } from "./consent";
import { readConsent, signConsent } from "./consent-token";

const req = { email: "parent@example.com", age: 9, exp: 2_000 };

describe("parent consent", () => {
  it("asks a parent under 13 only", () => {
    expect([5, 12, 13, 18].map(isUnder13)).toEqual([true, true, false, false]);
    expect(isUnder13("")).toBe(false);
  });
  it("accepts its own link until it expires", async () => {
    const t = await signConsent(req, "s");
    expect(await readConsent(t, "s", 1_000)).toEqual(req);
    expect(await readConsent(t, "s", 3_000)).toBeNull();
  });
  it("rejects a changed or foreign link", async () => {
    const t = await signConsent(req, "s");
    expect(await readConsent(t, "other", 1_000)).toBeNull();
    const forged = btoa(JSON.stringify({ ...req, email: "kid@example.com" })) + "." + t.split(".")[1];
    expect(await readConsent(forged, "s", 1_000)).toBeNull();
  });
});
