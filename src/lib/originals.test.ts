import { expect, test } from "vitest";

import { originalState, totalSize, withoutPreview } from "@/lib/originals";
import { makeAsset } from "@/test/fixtures";

const link = { source: "a", path: "one.jpg", original: "here" as const, size: 10 };

test("originalState puts a source that isn't connected before what the file was last seen as", () => {
  const connected = [{ id: "a", connected: true }];
  const unplugged = [{ id: "a", connected: false }];
  const online = makeAsset({ link: { ...link, original: "onlineOnly" } });

  expect(originalState(makeAsset(), connected)).toBe("vault");
  expect(originalState(makeAsset({ link }), connected)).toBe("here");
  expect(originalState(online, connected)).toBe("onlineOnly");
  expect(originalState(online, unplugged)).toBe("offline");
  expect(originalState(makeAsset({ link }), [])).toBe("offline");
});

test("withoutPreview leaves out online-only photos that were downloaded before", () => {
  const never = makeAsset({ id: 1, link: { ...link, original: "onlineOnly" } });
  const before = makeAsset({ id: 2, thumb: "/t.jpg", link: { ...link, original: "onlineOnly" } });
  expect(withoutPreview([never, before, makeAsset({ id: 3 })])).toEqual([never]);
});

test("totalSize counts linked originals only", () => {
  expect(totalSize([makeAsset({ link }), makeAsset({ link }), makeAsset()])).toBe(20);
});
