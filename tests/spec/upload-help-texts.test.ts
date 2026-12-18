// Spec: UL-3 (docs/spec/features/upload-size-and-errors.md). Every upload goes through the
// Vercel proxy, which refuses bodies over 4.5 MB: no screen may promise 5 or 10 MB again.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

describe("upload limits named in the portal", () => {
  it("never promise more than the 4 MB the proxy lets through", () => {
    const offenders = ["app", "components", "lib"]
      .flatMap((dir) => sources(dir))
      .flatMap((path) =>
        readFileSync(path, "utf8")
          .split("\n")
          .map((line, i) => ({ path, line: i + 1, text: line }))
          .filter(({ text }) => /\b(5|10)\s?MB\b/.test(text) && !/4\.5 MB/.test(text)),
      )
      .map(({ path, line, text }) => `${path}:${line}: ${text.trim()}`);
    expect(offenders).toEqual([]);
  });
});
