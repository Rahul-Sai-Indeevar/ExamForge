import { describe, expect, it } from "vitest";
import { slugify } from "./slug";

describe("slugify", () => {
  it("creates a readable lowercase slug", () => {
    expect(slugify("Class 12 Physics — Sample Paper")).toBe("class-12-physics-sample-paper");
  });

  it("replaces ampersands with 'and'", () => {
    expect(slugify("Organic Chemistry & Reactions")).toBe("organic-chemistry-and-reactions");
  });

  it("strips accents and collapses separators", () => {
    expect(slugify("  Résumé   Déjà Vu!! ")).toBe("resume-deja-vu");
  });

  it("falls back when nothing usable remains", () => {
    expect(slugify("???")).toBe("test");
    expect(slugify("???", "mock")).toBe("mock");
  });

  it("caps length and never ends with a dash", () => {
    const slug = slugify("a ".repeat(200));
    expect(slug.length).toBeLessThanOrEqual(100);
    expect(slug.endsWith("-")).toBe(false);
  });
});
