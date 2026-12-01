import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(path.resolve(__dirname, "../styles/app/redesign-tokens.css"), "utf8");

function token(name: string) {
  const match = new RegExp(`${name}:\\s*([^;]+);`).exec(css);
  return match?.[1].trim().toLowerCase();
}

describe("redesign tokens", () => {
  it("uses the plan's colour roles", () => {
    expect(token("--rd-canvas")).toBe("#ffffff");
    expect(token("--rd-surface")).toBe("#f5f5f7");
    expect(token("--rd-ink")).toBe("#111111");
    expect(token("--rd-muted")).toBe("#626267");
    expect(token("--rd-line")).toBe("#dedee2");
    expect(token("--rd-field-border")).toBe("#8e8e93");
    expect(token("--rd-focus")).toBe("#38383c");
    expect(token("--rd-button-hover")).toBe("#333333");
    expect(token("--rd-button-pressed")).toBe("#000000");
    expect(token("--rd-error")).toBe("#b42318");
    expect(token("--rd-sand")).toBe("#d6b98c");
    expect(token("--rd-sand-tint")).toBe("#f6efe3");
    expect(token("--rd-sand-text")).toBe("#8b5e34");
  });

  it("uses the app local fonts and scopes both palettes to the redesign", () => {
    expect(token("--rd-font")).toContain("var(--font-inter)");
    expect(token("--rd-heading")).toContain("var(--font-serif)");
    expect(token("--rd-observation")).toBe("#f3ede2");
    expect(css).toMatch(/\[data-theme="dark"\] \.para-rd/);
    expect(css).not.toMatch(/@font-face|@import|url\(/);
  });
});
