import { expect, test } from "@playwright/test";

test("landing opens in Vietnamese and keeps an empty code on the page", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/vi$/);
  await expect(page.getByLabel("PARA").first()).toBeVisible();
  await expect(page.getByRole("button", { name: /^(VI|EN)$/ })).toHaveCount(0);

  const code = page.getByLabel("Mã lớp");
  await expect(code).toBeVisible();
  await page.getByRole("button", { name: "Vào lớp" }).click();
  await expect(page).toHaveURL(/\/vi$/);
});

test("the english address stays in english", async ({ page }) => {
  await page.goto("/en");
  await expect(page).toHaveURL(/\/en$/);
  await expect(page.getByLabel("Class code")).toBeVisible();
  await expect(page.getByRole("button", { name: /^(VI|EN)$/ })).toHaveCount(0);
});

test("a class code opens the student join path", async ({ page }) => {
  await page.goto("/vi");
  await page.getByLabel("Mã lớp").fill("KMPRT");
  await page.getByRole("button", { name: "Vào lớp" }).click();
  await expect(page).toHaveURL(/\/vi\/join\/kmprt$/);
});

test("the ultrawide opening uses the viewport without losing the showcase preview", async ({
  page,
}) => {
  await page.setViewportSize({ width: 3440, height: 1440 });
  await page.goto("/vi");
  await expect(page.locator(".ed-story-track")).toHaveAttribute(
    "data-pinned",
    "true",
  );

  const layout = await page.evaluate(() => {
    const bounds = (selector: string) =>
      document.querySelector(selector)!.getBoundingClientRect();
    return {
      openingTop: bounds(".ed-opening").top,
      headerBottom: bounds(".ed-header").bottom,
      navWidth: bounds(".ed-nav").width,
      ctaBottom: bounds(".ed-opening .ed-button").bottom,
      stageTop: bounds(".ed-story").top,
      overflow: document.documentElement.scrollWidth > innerWidth,
    };
  });

  expect(layout.headerBottom).toBe(layout.openingTop);
  expect(layout.navWidth).toBeGreaterThan(3440 * 0.8);
  expect(layout.ctaBottom).toBeLessThan(layout.stageTop);
  expect(1440 - layout.stageTop).toBeGreaterThan(40);
  expect(1440 - layout.stageTop).toBeLessThan(120);
  expect(layout.overflow).toBe(false);
});

test("the cursor glow fades past the opening instead of stopping at its edge", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/en");
  await expect(page.locator(".ed-story-track")).toHaveAttribute(
    "data-pinned",
    "true",
  );

  const glow = page.locator(".ed-opening-glow");
  const opacity = () =>
    glow.evaluate((node) => Number(getComputedStyle(node).opacity));
  const seam = await page
    .locator(".ed-opening")
    .evaluate((node) => node.getBoundingClientRect().bottom);

  await page.mouse.move(48, seam - 140);
  await expect.poll(opacity).toBeGreaterThan(0.95);

  await page.mouse.move(48, seam + 36, { steps: 8 });
  await expect.poll(opacity).toBeLessThan(0.9);
  await expect.poll(opacity).toBeGreaterThan(0.4);
  await expect(page.locator(".ed-opening-hover")).toHaveCSS(
    "position",
    "fixed",
  );
  await expect(page.locator(".ed-opening-hover")).toHaveCSS(
    "pointer-events",
    "none",
  );

  await page.evaluate(() => window.scrollBy({ top: 460, behavior: "instant" }));
  await expect.poll(opacity).toBe(0);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator(".ed-opening-hover")).toBeHidden();
});

test("the showcase blends in its chapter light and keeps it clear of the demo", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/en");

  const coral = page.locator(".ed-opening-glow");
  const showcaseLight = page.locator(".ed-story-glow");
  const opacity = (light: typeof showcaseLight) =>
    light.evaluate((node) => Number(getComputedStyle(node).opacity));
  const seam = await page
    .locator(".ed-story-stage")
    .evaluate((node) => node.getBoundingClientRect().top);

  await page.mouse.move(300, seam - 70);
  await expect.poll(() => opacity(coral)).toBeGreaterThan(0.95);
  await expect.poll(() => opacity(showcaseLight)).toBe(0);

  await page.evaluate(() => window.scrollBy({ top: 110, behavior: "instant" }));
  await expect.poll(() => opacity(showcaseLight)).toBeGreaterThan(0.2);
  await expect.poll(() => opacity(coral)).toBeGreaterThan(0.4);

  await page.locator('.ed-nav [href="#how-it-works"]').click();
  await expect(page.locator(".ed-story-stage")).toHaveAttribute(
    "data-fullscreen",
    "",
  );
  const chapter = page.locator('.ed-story-chapter[data-active="true"]');
  const word = chapter.locator("h2 .ed-lift-word").first();
  const wordBox = (await word.boundingBox())!;
  await page.mouse.move(
    wordBox.x + wordBox.width / 2,
    wordBox.y + wordBox.height / 2,
  );
  await expect
    .poll(() =>
      word.evaluate((node) =>
        Number(node.style.getPropertyValue("--ed-word-lift")),
      ),
    )
    .toBeGreaterThan(0.8);
  await expect.poll(() => opacity(showcaseLight)).toBeGreaterThan(0.85);

  const demoBox = (await chapter.locator(".ed-demo-viewport").boundingBox())!;
  await page.mouse.move(demoBox.x - 18, demoBox.y + demoBox.height / 2);
  await expect.poll(() => opacity(showcaseLight)).toBeLessThan(0.35);
  await page.mouse.move(
    demoBox.x + demoBox.width / 2,
    demoBox.y + demoBox.height / 2,
  );
  await expect.poll(() => opacity(showcaseLight)).toBe(0);
  await expect(page.locator(".ed-story-surface")).toHaveCSS(
    "pointer-events",
    "none",
  );

  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(showcaseLight).toBeHidden();
});

test("the ripple settles and scrolling changes the showcase palette", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/en");

  const showcase = page.locator(".ed-story-glow");
  await expect(showcase).toHaveAttribute("data-palette", "take");

  const openingRipple = page.locator(".ed-opening-glow .ed-glow-ripple");
  const rippleOpacity = (ripple: typeof openingRipple) =>
    ripple.evaluate((node) => Number(getComputedStyle(node).opacity));
  await page.mouse.move(220, 430);
  await page.mouse.move(440, 430, { steps: 8 });
  await expect.poll(() => rippleOpacity(openingRipple)).toBeGreaterThan(0.08);
  await expect.poll(() => rippleOpacity(openingRipple)).toBe(0);

  await page.locator('.ed-nav [href="#how-it-works"]').click();
  await expect(page.locator(".ed-story-stage")).toHaveAttribute(
    "data-fullscreen",
    "",
  );
  const showcaseRipple = showcase.locator(".ed-glow-ripple");
  await page.mouse.move(245, 425);
  await expect.poll(() => rippleOpacity(showcaseRipple)).toBeGreaterThan(0.08);
  await expect.poll(() => rippleOpacity(showcaseRipple)).toBe(0);

  const palette = () =>
    showcase.evaluate((glow) => {
      const swatch = document.createElement("canvas").getContext("2d")!;
      swatch.fillStyle = getComputedStyle(glow)
        .getPropertyValue("--ed-story-light")
        .trim();
      swatch.fillRect(0, 0, 1, 1);
      return Array.from(swatch.getImageData(0, 0, 1, 1).data).slice(0, 3);
    });

  for (const [position, chapter, color] of [
    [0.18, "take", [180, 154, 190]],
    [0.5, "feedback", [205, 143, 164]],
    [0.82, "next", [229, 174, 137]],
    [0.5, "feedback", [205, 143, 164]],
  ] as const) {
    await page.locator(".ed-story-track").evaluate((rail, position) => {
      const stage = rail.querySelector<HTMLElement>(".ed-story-stage")!;
      const travel =
        rail.getBoundingClientRect().height - stage.getBoundingClientRect().height;
      window.scrollBy({
        top: rail.getBoundingClientRect().top + travel * position,
        behavior: "instant",
      });
    }, position);
    await expect(showcase).toHaveAttribute("data-palette", chapter);
    await expect.poll(palette).toEqual(color);
  }
});
