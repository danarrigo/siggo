import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./test";

test("Help me choose narrows and reorders the list through the URL and resets cleanly", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.method() !== "GET" || request.url().includes("/api/")) requests.push(request.url());
  });
  const cards = page.getByTestId("competition-card");
  await page.goto("/");
  await expect(cards).toHaveCount(10);
  await page.getByRole("button", { name: "Help me choose" }).click();
  const dialog = page.getByRole("dialog", { name: "Help me choose" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Reset" })).toHaveCount(0);
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze())
      .violations,
  ).toEqual([]);

  const time = dialog.getByRole("group", { name: "How much time do you have?" });
  await time.getByRole("radio", { name: "Few weeks" }).check();
  await time.getByRole("radio", { name: "Few weeks" }).press("ArrowDown");
  await expect(time.getByRole("radio", { name: "Multi-month" })).toBeChecked();
  await time.getByRole("radio", { name: "Few weeks" }).check();
  await dialog
    .getByRole("group", { name: "Which format works for you?" })
    .getByRole("radio", { name: "Online" })
    .check();
  await dialog
    .getByRole("group", { name: "What is your main goal?" })
    .getByRole("radio", { name: /Build a portfolio project/ })
    .check();
  await dialog.getByRole("button", { name: "Show matches" }).click();
  await expect(dialog).toBeHidden();

  await expect(page).toHaveURL(/\?effort=weeks&format=online&goal=portfolio$/);
  await expect(page.getByText("Picked for you:")).toContainText(
    "Few weeks · Online · Build a portfolio project first",
  );
  await expect(cards).toHaveCount(6);
  await expect(cards.first()).toContainText("Hackathon");
  await expect(cards.first().getByText("Few weeks", { exact: true })).toBeVisible();
  for (const card of await cards.all()) await expect(card).not.toContainText("Duration unknown");
  await expect(cards.filter({ hasText: "Campus AI Hack Weekend" })).toHaveCount(0);

  await page.reload();
  await expect(cards).toHaveCount(6);
  await page.getByRole("button", { name: "Help me choose" }).click();
  await expect(dialog.getByRole("radio", { name: /Build a portfolio project/ })).toBeChecked();
  await dialog.getByRole("button", { name: "Reset" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(cards).toHaveCount(10);
  await expect(page.getByText("Picked for you:")).toHaveCount(0);

  await page.getByRole("button", { name: "Help me choose" }).click();
  await dialog.getByRole("radio", { name: "Win a prize" }).check();
  await dialog.getByRole("button", { name: "Show matches" }).click();
  await expect(cards).toHaveCount(10);
  await expect(cards.nth(0).locator(".fact-prize")).not.toHaveClass(/not-published/);
  await expect(cards.nth(2).locator(".fact-prize")).not.toHaveClass(/not-published/);
  await expect(cards.nth(3).locator(".fact-prize")).toHaveClass(/not-published/);
  await page.getByRole("button", { name: "Reset choices" }).click();
  await expect(page).toHaveURL(/\/$/);
  expect(requests.filter((url) => url.includes("/api/"))).toEqual([]);
});
