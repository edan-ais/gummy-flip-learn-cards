import { describe, expect, it } from "vitest";
import { pemToPkcs8 } from "./google-play.server";

describe("google play server helpers", () => {
  it("decodes a PEM private key to DER bytes", () => {
    const der = pemToPkcs8("-----BEGIN PRIVATE KEY-----\nAQID\nBAU=\n-----END PRIVATE KEY-----\n");
    expect([...der]).toEqual([1, 2, 3, 4, 5]);
  });
});
