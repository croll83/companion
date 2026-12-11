// @vitest-environment jsdom
/**
 * Copying an image (file viewer): only in a secure context, where
 * ClipboardItem and clipboard.write exist; otherwise a clear error that says
 * why and what to do instead. The image goes on the clipboard as PNG, the one
 * type every browser accepts there, converted through a canvas when needed.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { canCopyImages, copyImageToClipboard, toPngBlob } from "./clipboard.js";

const originalClipboard = Object.getOwnPropertyDescriptor(window.navigator, "clipboard");

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  if (originalClipboard) Object.defineProperty(window.navigator, "clipboard", originalClipboard);
  else delete (window.navigator as { clipboard?: unknown }).clipboard;
});

function stubClipboard(write?: (items: unknown[]) => Promise<void>) {
  Object.defineProperty(window.navigator, "clipboard", { configurable: true, value: { writeText: vi.fn(), ...(write ? { write } : {}) } });
}

describe("canCopyImages", () => {
  it("is false over plain HTTP, where ClipboardItem is missing", () => {
    vi.stubGlobal("ClipboardItem", undefined);
    stubClipboard(vi.fn());
    expect(canCopyImages()).toBe(false);
  });

  it("is true with ClipboardItem and clipboard.write", () => {
    vi.stubGlobal("ClipboardItem", class {});
    stubClipboard(vi.fn());
    expect(canCopyImages()).toBe(true);
  });
});

describe("copyImageToClipboard", () => {
  it("explains what to do when the browser cannot copy images", async () => {
    vi.stubGlobal("ClipboardItem", undefined);
    stubClipboard();
    await expect(copyImageToClipboard(Promise.resolve(new Blob()))).rejects.toThrow(/HTTPS.*Copy image/);
  });

  it("writes one PNG item built from the image's promise", async () => {
    const items: Array<Record<string, Promise<Blob>>> = [];
    vi.stubGlobal("ClipboardItem", class { constructor(data: Record<string, Promise<Blob>>) { items.push(data); } });
    const write = vi.fn().mockResolvedValue(undefined);
    stubClipboard(write);
    const png = new Blob(["x"], { type: "image/png" });
    await copyImageToClipboard(Promise.resolve(png));
    expect(write).toHaveBeenCalledTimes(1);
    expect(Object.keys(items[0])).toEqual(["image/png"]);
    expect(await items[0]["image/png"]).toBe(png);
  });
});

describe("toPngBlob", () => {
  it("keeps a PNG as it is", async () => {
    const png = new Blob(["x"], { type: "image/png" });
    expect(await toPngBlob(png)).toBe(png);
  });

  it("draws another image type on a canvas and exports PNG", async () => {
    const png = new Blob(["p"], { type: "image/png" });
    const drawImage = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage } as never);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((cb: BlobCallback, type?: string) => { expect(type).toBe("image/png"); cb(png); });
    Object.defineProperty(HTMLImageElement.prototype, "decode", { configurable: true, value: () => Promise.resolve() });
    URL.createObjectURL = vi.fn(() => "blob:jpg");
    URL.revokeObjectURL = vi.fn();
    expect(await toPngBlob(new Blob(["j"], { type: "image/jpeg" }))).toBe(png);
    expect(drawImage).toHaveBeenCalled();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:jpg");
  });

  it("fails clearly when the canvas cannot export", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: vi.fn() } as never);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((cb: BlobCallback) => cb(null));
    Object.defineProperty(HTMLImageElement.prototype, "decode", { configurable: true, value: () => Promise.resolve() });
    URL.createObjectURL = vi.fn(() => "blob:gif");
    URL.revokeObjectURL = vi.fn();
    await expect(toPngBlob(new Blob(["g"], { type: "image/gif" }))).rejects.toThrow("Cannot convert the image");
  });

  it("fails clearly without a 2D context", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    Object.defineProperty(HTMLImageElement.prototype, "decode", { configurable: true, value: () => Promise.resolve() });
    URL.createObjectURL = vi.fn(() => "blob:gif");
    URL.revokeObjectURL = vi.fn();
    await expect(toPngBlob(new Blob(["g"], { type: "image/gif" }))).rejects.toThrow("Cannot convert the image");
  });
});
