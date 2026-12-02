import { describe, expect, it } from "vitest";
import fixture from "../test/fixtures/apple-jws.json";
import { APPLE_ROOT_G3_SHA256, verifyAppleJws } from "./apple-iap.server";

// Test-only certificate chain (not Apple's); the pin is passed in so the real Apple root stays the default.
describe("verifyAppleJws", () => {
  it("accepts a correctly signed transaction from a chain ending at the pinned root", async () => {
    const tx = await verifyAppleJws(fixture.jws, fixture.rootSha256);
    expect(tx.transactionId).toBe(fixture.tx.transactionId);
    expect(tx.productId).toBe("com.waiwiser.studylamb.brainbucks_50");
  });
  it("rejects a chain that does not end at Apple's real root", async () => {
    await expect(verifyAppleJws(fixture.jws)).rejects.toThrow(/not from Apple/);
    expect(APPLE_ROOT_G3_SHA256).toHaveLength(64);
  });
  it("rejects a tampered payload", async () => {
    const [h, , s] = fixture.jws.split(".");
    const forged = Buffer.from(JSON.stringify({ ...fixture.tx, productId: "com.waiwiser.studylamb.brainbucks_400" })).toString("base64url");
    await expect(verifyAppleJws(`${h}.${forged}.${s}`, fixture.rootSha256)).rejects.toThrow(/not from Apple/);
  });
  it("rejects garbage", async () => {
    await expect(verifyAppleJws("a.b.c", fixture.rootSha256)).rejects.toThrow();
  });
});
