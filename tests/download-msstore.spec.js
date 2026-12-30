// ut-docs#6408: the Windows download card links to the Microsoft Store
// listing, with an honest "United Kingdom only" line (ADR-0194 section 2).
// A plain link: no geo logic, no script, no third-party request.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const HREF = "https://apps.microsoft.com/detail/XP8M2DCXWBVSC3?gl=GB&hl=en-gb";

const strings = (name) => JSON.parse(readFileSync(new URL(`../i18n/${name}.json`, import.meta.url), "utf8"));
const en = strings("en");
// A text that has no translation yet is shown in English (by design).
const shown = (locale, key) => (locale === "en-gb" ? undefined : strings(locale)[key]) ?? en[key];

test("the English Store texts say United Kingdom only", () => {
  expect(en["dl.win.store"]).toBe("Microsoft Store (UK only)");
  expect(en["dl.win.store.note"]).toContain("United Kingdom only");
});

for (const locale of ["en-gb", "de-de", "ar-sa", "fa-ir"]) {
  test(`/${locale}/download Windows card links to the Microsoft Store`, async ({ page }) => {
    await page.route("https://api.github.com/**", (route) => route.abort());
    await page.goto(`/${locale}/download`);
    const link = page.locator("[data-testid=dl-msstore]");
    await expect(link).toHaveCount(1);
    expect(await link.getAttribute("href")).toBe(HREF);
    expect(await link.getAttribute("rel")).toContain("noopener");
    expect(await link.getAttribute("download")).toBeNull();
    expect(await link.getAttribute("data-dl")).toBeNull();
    await expect(link).toHaveText(shown(locale, "dl.win.store"));
    expect(await link.getAttribute("target")).toBeNull();
    expect(await link.getAttribute("hreflang")).toBe("en-GB");
    // The UK-only note is what a screen reader hears on focus.
    expect(await link.getAttribute("aria-describedby")).toBe("dl-msstore-note");
    const note = page.locator("#dl-msstore-note");
    await expect(note).toHaveCount(1);
    await expect(note).toHaveText(shown(locale, "dl.win.store.note"));
    // Sits inside the Windows card, after the two existing buttons.
    const card = page.locator(".dl-card", { has: link });
    await expect(card.locator("h3")).toContainText("Windows");
    await expect(card.locator("a.btn")).toHaveCount(3);
  });
}
