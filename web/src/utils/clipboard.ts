let clipboardFallbackInstalled = false;

function copyTextWithExecCommand(text: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof document === "undefined" || typeof document.execCommand !== "function") {
      reject(new Error("Clipboard fallback is unavailable"));
      return;
    }

    try {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.left = "-9999px";
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand("copy");
      document.body.removeChild(textarea);
      if (!copied) {
        reject(new Error("Copy command was rejected"));
        return;
      }
      resolve();
    } catch (error) {
      reject(error instanceof Error ? error : new Error("Clipboard copy failed"));
    }
  });
}

function unresolvedPromise(): Promise<void> {
  return new Promise(() => {});
}

export function installClipboardWriteFallback(): void {
  if (clipboardFallbackInstalled || typeof window === "undefined") return;
  clipboardFallbackInstalled = true;

  const nav = window.navigator as Navigator & {
    clipboard?: { writeText?: (text: string) => Promise<void> };
  };
  const clipboard = nav.clipboard;

  if (clipboard?.writeText) {
    const originalWriteText = clipboard.writeText.bind(clipboard);
    try {
      clipboard.writeText = async (text: string) => {
        try {
          await originalWriteText(text);
        } catch {
          try {
            await copyTextWithExecCommand(text);
          } catch {
            // Keep promise pending so callers that only handle success do not
            // receive a false positive and we avoid unhandled rejections.
            return unresolvedPromise();
          }
        }
      };
    } catch {
      // Clipboard object is read-only in this environment.
    }
    return;
  }

  try {
    Object.defineProperty(nav, "clipboard", {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          try {
            await copyTextWithExecCommand(text);
          } catch {
            // Keep promise pending so callers that only handle success do not
            // receive a false positive and we avoid unhandled rejections.
            return unresolvedPromise();
          }
        },
      },
    });
  } catch {
    // Navigator.clipboard cannot be reassigned in this environment.
  }
}

export function resetClipboardFallbackForTests(): void {
  clipboardFallbackInstalled = false;
}

/**
 * Whether this page can put an image on the clipboard. The async clipboard
 * API (ClipboardItem + clipboard.write) exists only in a secure context:
 * HTTPS or localhost. Over plain HTTP (a tailnet IP, say) only text can be
 * copied, through the execCommand fallback above.
 */
export function canCopyImages(): boolean {
  return typeof ClipboardItem !== "undefined" && typeof navigator.clipboard?.write === "function";
}

/** Pixels a converted image may have: phones refuse larger canvases. */
const MAX_PIXELS = 16_000_000;

/**
 * The size to draw an SVG at. Most generated diagrams (Mermaid and the like)
 * carry only a viewBox or a width of "100%", and the browser then reports a
 * 300x150 (or 0x0) image: take the SVG's own size instead, at 2x or the
 * screen's density, within the pixel budget.
 */
export function svgDrawSize(svgText: string, fallback: { width: number; height: number }): { width: number; height: number } {
  let width = 0;
  let height = 0;
  try {
    const root = new DOMParser().parseFromString(svgText, "image/svg+xml").documentElement;
    const absolute = (v: string | null) => (v && /^\s*[\d.]+\s*(px)?\s*$/.test(v) ? parseFloat(v) : 0);
    width = absolute(root.getAttribute("width"));
    height = absolute(root.getAttribute("height"));
    const box = (root.getAttribute("viewBox") ?? "").trim().split(/[\s,]+/).map(Number);
    if (box.length === 4 && box[2] > 0 && box[3] > 0) {
      if (!width && !height) { width = box[2]; height = box[3]; }
      else if (!height) height = (width * box[3]) / box[2];
      else if (!width) width = (height * box[2]) / box[3];
    }
  } catch {
    // Not parseable: use the browser's size.
  }
  if (!(width > 0 && height > 0)) {
    width = fallback.width > 0 ? fallback.width : 1024;
    height = fallback.height > 0 ? fallback.height : Math.round(width * 0.75);
  }
  const density = Math.max(2, typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1);
  const scale = Math.min(density, Math.sqrt(MAX_PIXELS / (width * height)));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** The image as PNG, the one image type every browser accepts on the clipboard. */
export async function toPngBlob(blob: Blob): Promise<Blob> {
  if (blob.type === "image/png") return blob;
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const natural = { width: img.naturalWidth, height: img.naturalHeight };
    const size = blob.type === "image/svg+xml" ? svgDrawSize(await blob.text(), natural) : natural;
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Cannot convert the image");
    ctx.drawImage(img, 0, 0, size.width, size.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((png) => (png ? resolve(png) : reject(new Error("Cannot convert the image"))), "image/png"),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Copy an image to the clipboard as PNG. The ClipboardItem is built right
 * away with a promise of the data, because Safari accepts clipboard.write
 * only inside the click that asked for it, not after an await.
 */
export async function copyImageToClipboard(blob: Promise<Blob>): Promise<void> {
  if (!canCopyImages()) {
    throw new Error("This browser can copy images only when Companion is opened over HTTPS. Long-press or right-click the image and choose Copy image.");
  }
  await navigator.clipboard.write([new ClipboardItem({ "image/png": blob.then(toPngBlob) })]);
}

/**
 * Copy a text that is known only a moment later (null: copy nothing). Inline
 * code waits to see whether a click is the first of a double click, which
 * selects instead. With the async clipboard API the ClipboardItem is created
 * now, inside the click, with a promise of the text: Safari allows the write
 * only from the click itself; a cancelled copy rejects the promise and the
 * clipboard keeps what it had. Without it (plain HTTP) the text goes through
 * writeText and its execCommand fallback, which Chrome and Firefox still
 * accept a moment after the click. Resolves to whether the text was copied.
 */
export function copyTextDeferred(text: Promise<string | null>): Promise<boolean> {
  if (canCopyImages()) {
    const data = text.then((t) => {
      if (t === null) throw new Error("Copy cancelled");
      return new Blob([t], { type: "text/plain" });
    });
    data.catch(() => {});
    return navigator.clipboard.write([new ClipboardItem({ "text/plain": data })]).then(() => true, () => false);
  }
  return text.then((t) => (t === null ? false : navigator.clipboard.writeText(t).then(() => true)));
}
