import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ rows: [] as { extracted_text: string }[], pdf: vi.fn<() => Promise<string | null>>(), asked: [] as string[] }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getUser: async () => ({ data: { user: { id: 'student-one' } } }) },
    from: () => ({ select: () => {
      const query = { eq: (c: string, value: string) => { if (c === 'file_hash') mocks.asked.push(value); return query; },
        neq: () => query, limit: async () => ({ data: mocks.rows }) };
      return query;
    } }),
  },
}));
vi.mock("./pdf-text", () => ({ extractPdfText: mocks.pdf }));

import { readLocally } from "./prepare-upload";

const pdf = () => new File(["%PDF"], "chapter.pdf", { type: "application/pdf" });

describe("reading uploads without AI", () => {
  beforeEach(() => { mocks.rows = []; mocks.asked = []; mocks.pdf.mockReset(); });

  it("uses the PDF's own words when it has them", async () => {
    mocks.pdf.mockResolvedValue("Mitosis has four phases.");
    expect(await readLocally(pdf(), "h1")).toBe("Mitosis has four phases.");
    expect(mocks.asked).toEqual([]);
  });
  it("reuses the text of a scan this student uploaded before", async () => {
    mocks.pdf.mockResolvedValue(null);
    mocks.rows = [{ extracted_text: "Osmosis moves water." }];
    expect(await readLocally(pdf(), "h2")).toBe("Osmosis moves water.");
    expect(mocks.asked).toEqual(["h2"]);
  });
  it("leaves a new scan or photo for the AI reader", async () => {
    mocks.pdf.mockResolvedValue(null);
    expect(await readLocally(pdf(), "h3")).toBe("");
    expect(await readLocally(new File(["x"], "page.jpg", { type: "image/jpeg" }), "h4")).toBe("");
  });
});
