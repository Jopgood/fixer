import { describe, expect, it } from "vitest";

import { offeredSections, type Command } from "@/lib/commands";

const command = (label: string, enabled?: boolean): Command => ({ label, run: () => {}, enabled });

describe("offeredSections", () => {
  it("leaves out commands that are off, and the sections that empties", () => {
    const open = command("Open");
    const rename = command("Rename", true);
    expect(offeredSections([[open, command("Zoom", false)], [command("Accept", false)], [rename]])).toEqual([
      [open],
      [rename],
    ]);
  });

  it("leaves out a submenu with nothing on it", () => {
    const rating = { label: "Rating", submenu: [[command("Clear", false)]] };
    const add = { label: "Add to", submenu: [[], [command("New")]] };
    expect(offeredSections([[rating, add]])).toEqual([[add]]);
  });
});
