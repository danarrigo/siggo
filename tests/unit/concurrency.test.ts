import { expect, it } from "vitest";
import { settleWithConcurrency } from "../../src/lib/concurrency";

const tick = () => new Promise((resolve) => setTimeout(resolve, 1));

it("never runs more than the limit at once and keeps result order", async () => {
  let running = 0;
  let peak = 0;
  const results = await settleWithConcurrency([...Array(20).keys()], 8, async (value) => {
    running++;
    peak = Math.max(peak, running);
    await tick();
    running--;
    return value * 2;
  });
  expect(peak).toBe(8);
  expect(results.map((result) => result.status === "fulfilled" && result.value)).toEqual(
    [...Array(20).keys()].map((value) => value * 2),
  );
});

it("isolates failures so remaining tasks still run", async () => {
  const seen: number[] = [];
  const results = await settleWithConcurrency([1, 2, 3, 4], 2, async (value) => {
    seen.push(value);
    if (value === 2) throw new Error("boom");
    return value;
  });
  expect(seen.sort()).toEqual([1, 2, 3, 4]);
  expect(results.map((result) => result.status)).toEqual([
    "fulfilled",
    "rejected",
    "fulfilled",
    "fulfilled",
  ]);
});

it("handles empty input and invalid limits", async () => {
  expect(await settleWithConcurrency([], 8, async () => 1)).toEqual([]);
  expect(await settleWithConcurrency([1, 2], 0, async (value) => value)).toHaveLength(2);
});
