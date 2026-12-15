import { expect, test } from "./test";

test("compare tray sticks to the bottom, removes titles, and opens comparison by keyboard", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("textbox", { name: "Search competitions" })).toBeEnabled();
  const cards = page.getByTestId("competition-card");
  const tray = page.getByRole("region", { name: "Comparison selection" });
  await expect(tray).toHaveCount(0);

  const titles: string[] = [];
  for (const index of [0, 1, 2]) {
    const title = (await cards.nth(index).getByRole("heading").innerText()).trim();
    titles.push(title);
    await cards
      .nth(index)
      .getByRole("button", { name: `Compare ${title}`, exact: true })
      .click();
  }
  await expect(tray).toBeVisible();
  for (const title of titles) await expect(tray.getByText(title, { exact: true })).toBeVisible();
  const viewport = page.viewportSize()!;
  const box = (await tray.boundingBox())!;
  expect(Math.abs(box.y + box.height - viewport.height)).toBeLessThanOrEqual(1);

  await tray.getByRole("button", { name: `Remove ${titles[2]} from comparison` }).click();
  await expect(tray.getByText(titles[2], { exact: true })).toHaveCount(0);
  await tray.getByRole("button", { name: `Remove ${titles[1]} from comparison` }).click();
  const compare = tray.getByRole("button", { name: "Compare (1)", exact: true });
  await expect(compare).toBeDisabled();
  await cards
    .nth(1)
    .getByRole("button", { name: `Compare ${titles[1]}`, exact: true })
    .click();
  const ready = tray.getByRole("button", { name: "Compare (2)", exact: true });
  await expect(ready).toBeEnabled();

  await page.mouse.wheel(0, 100000);
  await expect
    .poll(() => page.evaluate(() => window.scrollY + window.innerHeight))
    .toBeGreaterThanOrEqual(await page.evaluate(() => document.body.scrollHeight - 1));
  const footer = (await page.locator(".page-footer").boundingBox())!;
  const trayTop = (await tray.boundingBox())!.y;
  expect(footer.y + footer.height).toBeLessThanOrEqual(trayTop + 1);

  await tray.getByRole("button", { name: `Remove ${titles[0]} from comparison` }).focus();
  await page.keyboard.press("Tab");
  await expect(
    tray.getByRole("button", { name: `Remove ${titles[1]} from comparison` }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(tray.getByRole("button", { name: "Clear selection" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(ready).toBeFocused();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Compare opportunities" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("heading", { name: titles[0] })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(ready).toBeFocused();
});
