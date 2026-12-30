import { describe, expect, it } from "vitest";
import { HUBL_ORG } from "./hubl";
describe("HUBLNet settings", () => {
  it("uses the Helping Unite Businesses org", () => expect(HUBL_ORG).toBe("04ca9689-9d94-4c69-87c4-5ade501c730c"));
});
