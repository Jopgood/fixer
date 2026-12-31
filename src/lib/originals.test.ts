import { expect, test } from "vitest";

import { copyable, originalState, sourcePhotos, totalSize, withoutPreview } from "@/lib/originals";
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

test("copyable leaves out photos in the vault, and ones whose originals can't be read", () => {
  const sources = [
    { id: "a", connected: true },
    { id: "b", connected: false },
  ];
  const here = makeAsset({ id: 1, link });
  const online = makeAsset({ id: 2, link: { ...link, original: "onlineOnly" } });
  const missing = makeAsset({ id: 3, link: { ...link, original: "missing" } });
  const offline = makeAsset({ id: 4, link: { ...link, source: "b" } });
  expect(copyable([here, online, missing, offline, makeAsset({ id: 5 })], sources)).toEqual([here, online]);
});

test("sourcePhotos tells a source's links from what its syncs copied in", () => {
  const importedAt = "2026-12-01T10:00:00Z";
  const linked = makeAsset({ id: 1, importedAt, link });
  const copied = makeAsset({ id: 2, importedAt });
  const elsewhere = makeAsset({ id: 3, importedAt, link: { ...link, source: "b" } });
  const byHand = makeAsset({ id: 4, importedAt: "2026-12-02T10:00:00Z" });
  const copiedAgain = makeAsset({ id: 5, path: "2026/2026-12-03 Card/five.jpg" });
  const syncs = [
    { importedAt: "2026-12-03T10:00:00Z", folders: ["2026/2026-12-03 Card"], replacedLinks: true },
    { importedAt, folders: ["2026/2026-12-01 Card"], replacedLinks: false },
  ];
  expect(sourcePhotos([linked, copied, elsewhere, byHand, copiedAgain], "a", syncs)).toEqual({
    linked: [linked],
    copied: [copied, copiedAgain],
  });
});
