import { describe, expect, it } from "vitest";

import { sharedFact } from "@/lib/photo-facts";
import { makeAsset } from "@/test/fixtures";

const nikon = makeAsset({ id: 1, camera: "Nikon Z6" });
const scan = makeAsset({ id: 2, camera: "Noritsu", setCamera: "Nikon FM2", stock: "Kodak Portra 400" });

describe("sharedFact", () => {
  it("offers what the file says while nothing is set", () => {
    expect(sharedFact([nikon], "camera")).toEqual({
      value: "",
      fallback: "Nikon Z6",
      mixed: false,
      overridesFile: false,
    });
  });

  it("puts what a person set over the file", () => {
    expect(sharedFact([scan], "camera")).toEqual({
      value: "Nikon FM2",
      fallback: "",
      mixed: false,
      overridesFile: true,
    });
  });

  it("shows nothing but Mixed when the photos differ", () => {
    expect(sharedFact([nikon, scan], "camera")).toMatchObject({ value: "", fallback: "", mixed: true });
    expect(sharedFact([nikon, scan], "stock")).toMatchObject({ value: "", fallback: "", mixed: true });
  });

  it("shares a value set on one photo and read from another's file", () => {
    const set = makeAsset({ id: 3, setCamera: "Nikon Z6" });
    expect(sharedFact([set, nikon], "camera")).toMatchObject({
      value: "",
      fallback: "Nikon Z6",
      mixed: false,
    });
  });

  it("shares a set value whatever the files say", () => {
    const other = makeAsset({ id: 4, camera: "Epson", setCamera: "Nikon FM2" });
    expect(sharedFact([scan, other], "camera")).toMatchObject({ value: "Nikon FM2", mixed: false });
  });

  it("never offers a scan's own date", () => {
    const capturedAt = "2026-12-02T10:00:00";
    const photo = makeAsset({ capturedAt, shotDate: capturedAt, dateSource: "exif" });
    expect(sharedFact([photo], "shotDate").fallback).toBe(capturedAt);
    const film = makeAsset({
      capturedAt,
      stock: "Kodak Portra 400",
      setShotDate: "2026-08",
      dateSource: "set",
    });
    expect(sharedFact([film], "shotDate")).toMatchObject({ value: "2026-08", overridesFile: false });
  });
});
