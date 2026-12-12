import { describe, expect, it } from "vitest";
import { allowedByList } from "./push.server";

describe("push isolation allowlist", () => {
  it("fails closed: unset or empty means nobody can be sent to", () => {
    expect(allowedByList(undefined, "u1")).toBe(false);
    expect(allowedByList("", "u1")).toBe(false);
    expect(allowedByList("  , ", "u1")).toBe(false);
  });
  it("list set: only listed users can be sent to (isolation state)", () => {
    expect(allowedByList("edan-id", "edan-id")).toBe(true);
    expect(allowedByList("edan-id", "student-id")).toBe(false);
    expect(allowedByList(" edan-id , qa-id ", "qa-id")).toBe(true);
    expect(allowedByList("edan-id,qa-id", "edan-id-2")).toBe(false);
  });
  it("star is the explicit rollout state", () => {
    expect(allowedByList("*", "anyone")).toBe(true);
  });
});
