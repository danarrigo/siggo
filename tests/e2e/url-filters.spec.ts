import { expect, test } from "./test";

test("filters live in the URL, restore on reload, and follow back/forward", async ({ page }) => {
  const cards = page.getByTestId("competition-card");
  await page.goto("/");
  await expect(page).toHaveURL(/\/$/);
  await expect(cards).toHaveCount(10);
  const documents: string[] = [];
  page.on("request", (request) => {
    if (request.resourceType() === "document") documents.push(request.url());
  });

  await page.getByRole("button", { name: "Hackathons", exact: true }).click();
  await expect(page).toHaveURL(/\?type=hackathon$/);
  await expect(cards).toHaveCount(4);
  await page.getByRole("textbox", { name: "Search competitions" }).fill("plays");
  await expect(page).toHaveURL(/\?q=plays&type=hackathon$/);
  await expect(cards).toHaveCount(1);
  await page.getByRole("button", { name: "All competitions", exact: true }).click();
  await expect(page).toHaveURL(/\?view=all&q=plays&type=hackathon$/);
  await page.getByRole("combobox", { name: "Sort opportunities" }).selectOption("relevance");
  await expect(page).toHaveURL(/sort=relevance/);
  expect(documents).toEqual([]);

  await page.reload();
  await expect(page.getByRole("button", { name: "All competitions" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page.getByRole("textbox", { name: "Search competitions" })).toHaveValue("plays");
  await expect(page.getByRole("button", { name: "Hackathons", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByRole("combobox", { name: "Sort opportunities" })).toHaveValue("relevance");
  await expect(cards).toHaveCount(1);

  await page.goBack();
  await expect(page).toHaveURL(/\?view=all&q=plays&type=hackathon$/);
  await expect(page.getByRole("combobox", { name: "Sort opportunities" })).toHaveValue("deadline");
  await page.goBack();
  await expect(page).toHaveURL(/\?q=plays&type=hackathon$/);
  await expect(page.getByRole("button", { name: "For you", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("textbox", { name: "Search competitions" })).toHaveValue("");
  await expect(cards).toHaveCount(10);
  await page.goForward();
  await expect(page).toHaveURL(/\?q=plays&type=hackathon$/);
  await expect(page.getByRole("textbox", { name: "Search competitions" })).toHaveValue("plays");
  await expect(cards).toHaveCount(1);
});

test("a shared URL opens the saved archive with its filters and clears back to a plain URL", async ({
  page,
}) => {
  await page.goto("/?view=saved&saved=archive&source=evalai&topic=games");
  await expect(page.getByRole("button", { name: /^Archive/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByRole("combobox", { name: "Filter by source" })).toHaveValue("evalai");
  await expect(page.getByRole("button", { name: "Remove topic: games" })).toBeVisible();
  await page.getByRole("button", { name: "Clear filters", exact: true }).click();
  await expect(page).toHaveURL(/\?view=saved&saved=archive$/);
  await page.getByRole("button", { name: "For you", exact: true }).click();
  await expect(page).toHaveURL(/\?saved=archive$/);
});
