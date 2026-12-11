// @vitest-environment jsdom
/**
 * Copying an image (file viewer): only in a secure context, where
 * ClipboardItem and clipboard.write exist; otherwise a clear error that says
 * why and what to do instead. The image goes on the clipboard as PNG, the one
 * type every browser accepts there, converted through a canvas when needed.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { canCopyImages, copyImageToClipboard, copyTextDeferred, svgDrawSize, toPngBlob } from "./clipboard.js";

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

describe("svgDrawSize", () => {
  it("takes the viewBox of an SVG without its own size, at 2x", () => {
    expect(svgDrawSize('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 400"/>', { width: 300, height: 150 })).toEqual({ width: 1600, height: 800 });
  });

  it("uses absolute width and height, and completes one from the viewBox ratio", () => {
    expect(svgDrawSize('<svg xmlns="http://www.w3.org/2000/svg" width="100px" height="50"/>', { width: 0, height: 0 })).toEqual({ width: 200, height: 100 });
    expect(svgDrawSize('<svg xmlns="http://www.w3.org/2000/svg" width="200" viewBox="0 0 100 50"/>', { width: 0, height: 0 })).toEqual({ width: 400, height: 200 });
    expect(svgDrawSize('<svg xmlns="http://www.w3.org/2000/svg" height="100" width="100%" viewBox="0 0 100 50"/>', { width: 0, height: 0 })).toEqual({ width: 400, height: 200 });
  });

  it("stays within the pixel budget phones accept", () => {
    const size = svgDrawSize('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 30000"/>', { width: 0, height: 0 });
    expect(size.width * size.height).toBeLessThanOrEqual(16_000_000 * 1.01);
    expect(size.height / size.width).toBeCloseTo(25, 0);
  });

  it("falls back to the browser's size, or a default, without any size", () => {
    expect(svgDrawSize('<svg xmlns="http://www.w3.org/2000/svg"/>', { width: 300, height: 150 })).toEqual({ width: 600, height: 300 });
    expect(svgDrawSize("not svg at all", { width: 0, height: 0 })).toEqual({ width: 2048, height: 1536 });
  });
});

describe("copyTextDeferred", () => {
  it("creates the ClipboardItem at once and writes the text when it comes", async () => {
    const items: Array<Record<string, Promise<Blob>>> = [];
    vi.stubGlobal("ClipboardItem", class { constructor(data: Record<string, Promise<Blob>>) { items.push(data); } });
    const write = vi.fn(async (list: unknown[]) => { await Promise.all(list.map(() => items[0]["text/plain"])); });
    stubClipboard(write);
    let settle: (t: string | null) => void = () => {};
    const done = copyTextDeferred(new Promise((r) => { settle = r; }));
    expect(write).toHaveBeenCalledTimes(1);
    settle("ls -la");
    expect(await done).toBe(true);
    expect(await (await items[0]["text/plain"]).text()).toBe("ls -la");
  });

  it("writes nothing when the copy is cancelled", async () => {
    const items: Array<Record<string, Promise<Blob>>> = [];
    vi.stubGlobal("ClipboardItem", class { constructor(data: Record<string, Promise<Blob>>) { items.push(data); } });
    stubClipboard(vi.fn(async () => { await items[0]["text/plain"]; }));
    expect(await copyTextDeferred(Promise.resolve(null))).toBe(false);
  });

  it("goes through writeText without ClipboardItem (plain HTTP)", async () => {
    vi.stubGlobal("ClipboardItem", undefined);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(window.navigator, "clipboard", { configurable: true, value: { writeText } });
    expect(await copyTextDeferred(Promise.resolve("pwd"))).toBe(true);
    expect(writeText).toHaveBeenCalledWith("pwd");
    expect(await copyTextDeferred(Promise.resolve(null))).toBe(false);
    expect(writeText).toHaveBeenCalledTimes(1);
  });
});

describe("toPngBlob with an SVG", () => {
  it("draws it at the SVG's own size", async () => {
    const png = new Blob(["p"], { type: "image/png" });
    const drawImage = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage } as never);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((cb: BlobCallback) => cb(png));
    Object.defineProperty(HTMLImageElement.prototype, "decode", { configurable: true, value: () => Promise.resolve() });
    URL.createObjectURL = vi.fn(() => "blob:svg");
    URL.revokeObjectURL = vi.fn();
    const svg = new Blob(['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 400"/>'], { type: "image/svg+xml" });
    expect(await toPngBlob(svg)).toBe(png);
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 1600, 800);
  });
});
