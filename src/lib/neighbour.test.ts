import { expect, it } from "vitest";

import { neighbour } from "@/lib/neighbour";

it("moves to the next photo that stays", () => {
  expect(neighbour([1, 2, 3, 4], [2], 2)).toBe(3);
  expect(neighbour([1, 2, 3, 4], [2, 3], 2)).toBe(4);
});

it("moves back when nothing after it stays", () => {
  expect(neighbour([1, 2, 3, 4], [4], 4)).toBe(3);
  expect(neighbour([1, 2, 3, 4], [2, 4], 4)).toBe(3);
});

it("has nowhere to go when they all leave", () => {
  expect(neighbour([1, 2], [1, 2], 1)).toBeNull();
});
