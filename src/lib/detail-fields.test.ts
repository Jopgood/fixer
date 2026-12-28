import { expect, it } from "vitest";

import { DETAIL_FIELDS, hasDetail } from "@/lib/detail-fields";
import { makeAsset } from "@/test/fixtures";

it("shows a field for a value of the photo's own or its file's", () => {
  const shown = (asset: ReturnType<typeof makeAsset>) =>
    DETAIL_FIELDS.filter((field) => hasDetail(asset, field));
  expect(shown(makeAsset({ tags: ["dusk"] }))).toEqual([]);
  expect(shown(makeAsset({ camera: "Nikon Z6", setLens: "50mm", tags: ["Places|Boston"] }))).toEqual([
    "place",
    "camera",
    "lens",
  ]);
});
