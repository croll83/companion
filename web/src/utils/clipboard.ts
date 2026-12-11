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

/** The image as PNG, the one image type every browser accepts on the clipboard. */
export async function toPngBlob(blob: Blob): Promise<Blob> {
  if (blob.type === "image/png") return blob;
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Cannot convert the image");
    ctx.drawImage(img, 0, 0);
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
