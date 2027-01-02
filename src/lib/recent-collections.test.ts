import { expect, it } from "vitest";

import { recentFirst } from "@/lib/recent-collections";

const collections = ["autumn", "boston", "cats", "dusk"].map((id) => ({ id }));
const order = (recent: string[]) => recentFirst(collections, recent).map(({ id }) => id);

it("puts the last used first and leaves the rest in order", () => {
  expect(order(["cats", "boston"])).toEqual(["cats", "boston", "autumn", "dusk"]);
});

it("ignores ones that aren't in the vault", () => {
  expect(order(["elsewhere", "dusk"])).toEqual(["dusk", "autumn", "boston", "cats"]);
  expect(order([])).toEqual(["autumn", "boston", "cats", "dusk"]);
});
