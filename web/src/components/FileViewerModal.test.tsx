// @vitest-environment jsdom
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { useStore } from "../store.js";

// The viewer renders through the chat's MarkdownContent so both get the same
// element styling; mock the library underneath it, not the component.
vi.mock("react-markdown", () => ({
  default: ({ children }: { children: string }) => <div data-testid="md">{children}</div>,
}));
vi.mock("remark-gfm", () => ({ default: () => {} }));

const readFile = vi.hoisted(() => vi.fn());
const getFileBlob = vi.hoisted(() => vi.fn());
vi.mock("../api.js", () => ({ api: { readFile, getFileBlob } }));

import { FileViewerModal } from "./FileViewerModal.js";

function open(path: string) {
  useStore.getState().openFileViewer(path);
}

describe("FileViewerModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useStore.getState().closeFileViewer();
    global.URL.createObjectURL = vi.fn(() => "blob:fake");
    global.URL.revokeObjectURL = vi.fn();
  });

  it("renders nothing until a file is opened", () => {
    const { container } = render(<FileViewerModal />);
    expect(container.firstChild).toBeNull();
  });

  it("renders markdown through /fs/read", async () => {
    readFile.mockResolvedValue({ path: "/h/a.md", content: "# Titolo" });
    render(<FileViewerModal />);
    open("/h/a.md");
    await waitFor(() => expect(screen.getByTestId("md")).not.toBeNull());
    expect(readFile).toHaveBeenCalledWith("/h/a.md");
    expect(screen.getByTestId("md").textContent).toBe("# Titolo");
  });

  it("renders text files as monospace, not markdown", async () => {
    readFile.mockResolvedValue({ path: "/h/s.log", content: "line one" });
    const { container } = render(<FileViewerModal />);
    open("/h/s.log");
    await waitFor(() => expect(container.querySelector("pre")).not.toBeNull());
    expect(screen.queryByTestId("md")).toBeNull();
  });

  it("loads images as a blob (so auth headers are sent)", async () => {
    getFileBlob.mockResolvedValue("blob:fake");
    const { container } = render(<FileViewerModal />);
    open("/h/pic.png");
    await waitFor(() => expect(container.querySelector("img")).not.toBeNull());
    expect(getFileBlob).toHaveBeenCalledWith("/h/pic.png");
    expect(readFile).not.toHaveBeenCalled();
  });

  it("offers download instead of previewing an unsupported type", async () => {
    render(<FileViewerModal />);
    open("/h/archive.zip");
    await waitFor(() => expect(screen.getByText(/can't be previewed/)).not.toBeNull());
    expect(readFile).not.toHaveBeenCalled();
    expect(getFileBlob).not.toHaveBeenCalled();
  });

  it("surfaces a read failure instead of hanging on 'Loading'", async () => {
    // e.g. the path is outside the server's allowed directories (403).
    readFile.mockRejectedValue(new Error("Path outside allowed directories"));
    render(<FileViewerModal />);
    open("/etc/shadow.md");
    await waitFor(() => expect(screen.getByRole("alert")).not.toBeNull());
    expect(screen.getByRole("alert").textContent).toContain("Path outside allowed");
  });

  it("closes on the close button and on Escape", async () => {
    readFile.mockResolvedValue({ path: "/h/a.md", content: "x" });
    render(<FileViewerModal />);
    open("/h/a.md");
    await waitFor(() => expect(screen.getByRole("dialog")).not.toBeNull());
    fireEvent.click(screen.getByLabelText("Close"));
    await waitFor(() => expect(useStore.getState().viewerFilePath).toBeNull());

    open("/h/a.md");
    await waitFor(() => expect(screen.getByRole("dialog")).not.toBeNull());
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(useStore.getState().viewerFilePath).toBeNull());
  });

  it("renders markdown through the shared, styled renderer", async () => {
    // A bare <Markdown> loses headings/bold/lists to Tailwind's preflight, so
    // the viewer must go through MarkdownContent like the chat does. Its
    // wrapper is the only place that carries markdown-body.
    readFile.mockResolvedValue({ path: "/h/a.md", content: "# T\n\n**b**\n\n- x" });
    render(<FileViewerModal />);
    open("/h/a.md");
    await waitFor(() => expect(screen.getByTestId("md")).not.toBeNull());
    expect(screen.getByTestId("md").closest(".markdown-body")).not.toBeNull();
  });
  it("downloads through an authenticated blob fetch and revokes the temporary URL", async () => {
    // Binary files have no blob yet: download must fetch one (auth headers),
    // click a synthetic <a download>, and revoke the URL later to avoid a leak.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      getFileBlob.mockResolvedValue("blob:dl");
      const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
      render(<FileViewerModal />);
      open("/h/archive.zip");
      await waitFor(() => expect(screen.getByText(/can't be previewed/)).not.toBeNull());
      fireEvent.click(screen.getByText("Download"));
      await waitFor(() => expect(clickSpy).toHaveBeenCalledTimes(1));
      const anchor = clickSpy.mock.instances[0] as unknown as HTMLAnchorElement;
      expect(anchor.download).toBe("archive.zip");
      expect(anchor.href).toBe("blob:dl");
      expect(getFileBlob).toHaveBeenCalledWith("/h/archive.zip");
      // The anchor is removed right after the click.
      expect(document.querySelector("a[download]")).toBeNull();
      expect(URL.revokeObjectURL).not.toHaveBeenCalled();
      vi.advanceTimersByTime(10_000);
      expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:dl");
      clickSpy.mockRestore();
    } finally {
      vi.useRealTimers();
    }
  });

  it("reuses the already-loaded image blob for download without refetching or revoking it", async () => {
    // The preview still needs the blob URL, so download must not revoke it.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      getFileBlob.mockResolvedValue("blob:img");
      const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
      const { container } = render(<FileViewerModal />);
      open("/h/pic.png");
      await waitFor(() => expect(container.querySelector("img")).not.toBeNull());
      fireEvent.click(screen.getByText("Download"));
      await waitFor(() => expect(clickSpy).toHaveBeenCalledTimes(1));
      expect(getFileBlob).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(10_000);
      expect(URL.revokeObjectURL).not.toHaveBeenCalled();
      clickSpy.mockRestore();
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows a download failure in the alert area", async () => {
    getFileBlob.mockRejectedValue(new Error("401 Unauthorized"));
    render(<FileViewerModal />);
    open("/h/archive.zip");
    await waitFor(() => expect(screen.getByText(/can't be previewed/)).not.toBeNull());
    fireEvent.click(screen.getByText("Download"));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("401 Unauthorized"));
  });

  it("falls back to a generic message when a non-Error is thrown", async () => {
    readFile.mockRejectedValue("boom");
    render(<FileViewerModal />);
    open("/h/a.txt");
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Cannot open file"));
  });

  it("revokes an image blob that arrives after the viewer was closed", async () => {
    // Closing before the fetch resolves must not leak the object URL.
    let resolve!: (u: string) => void;
    getFileBlob.mockReturnValue(new Promise<string>((r) => { resolve = r; }));
    render(<FileViewerModal />);
    open("/h/pic.png");
    await waitFor(() => expect(getFileBlob).toHaveBeenCalled());
    useStore.getState().closeFileViewer();
    resolve("blob:late");
    await waitFor(() => expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:late"));
  });

  it("closes when the backdrop is clicked but not when the dialog body is", async () => {
    readFile.mockResolvedValue({ path: "/h/a.md", content: "x" });
    render(<FileViewerModal />);
    open("/h/a.md");
    await waitFor(() => expect(screen.getByRole("dialog")).not.toBeNull());
    fireEvent.click(screen.getByRole("dialog"));
    expect(useStore.getState().viewerFilePath).toBe("/h/a.md");
    fireEvent.click(screen.getByRole("presentation"));
    await waitFor(() => expect(useStore.getState().viewerFilePath).toBeNull());
  });
  // Copy, beside Download: the text of a text or Markdown file (its source),
  // or the image itself as PNG. A failed copy says why without hiding the
  // file; a file that cannot be shown has nothing to copy.
  describe("Copy", () => {
    const originalClipboard = Object.getOwnPropertyDescriptor(window.navigator, "clipboard");
    afterEach(() => {
      vi.unstubAllGlobals();
      if (originalClipboard) Object.defineProperty(window.navigator, "clipboard", originalClipboard);
      else delete (window.navigator as { clipboard?: unknown }).clipboard;
    });

    it("copies the source of a markdown file", async () => {
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(window.navigator, "clipboard", { configurable: true, value: { writeText } });
      readFile.mockResolvedValue({ path: "/h/a.md", content: "# Titolo\n\ntesto" });
      render(<FileViewerModal />);
      open("/h/a.md");
      fireEvent.click(await screen.findByRole("button", { name: "Copy" }));
      expect(writeText).toHaveBeenCalledWith("# Titolo\n\ntesto");
      expect(await screen.findByRole("button", { name: "Copied" })).toBeInTheDocument();
    });

    it("copies an image as PNG", async () => {
      const items: Array<Record<string, Promise<Blob>>> = [];
      vi.stubGlobal("ClipboardItem", class { constructor(data: Record<string, Promise<Blob>>) { items.push(data); } });
      const write = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(window.navigator, "clipboard", { configurable: true, value: { writeText: vi.fn(), write } });
      const png = new Blob(["p"], { type: "image/png" });
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ blob: () => Promise.resolve(png) }));
      getFileBlob.mockResolvedValue("blob:img");
      render(<FileViewerModal />);
      open("/h/pic.png");
      await screen.findByRole("img");
      fireEvent.click(screen.getByRole("button", { name: "Copy" }));
      expect(await screen.findByRole("button", { name: "Copied" })).toBeInTheDocument();
      expect(fetch).toHaveBeenCalledWith("blob:img");
      expect(await items[0]["image/png"]).toBe(png);
    });

    it("explains a failed image copy and keeps the image on screen", async () => {
      vi.stubGlobal("ClipboardItem", undefined);
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ blob: () => Promise.resolve(new Blob()) }));
      getFileBlob.mockResolvedValue("blob:img");
      render(<FileViewerModal />);
      open("/h/pic.png");
      await screen.findByRole("img");
      fireEvent.click(screen.getByRole("button", { name: "Copy" }));
      expect(await screen.findByRole("alert")).toHaveTextContent(/HTTPS/);
      expect(screen.getByRole("img")).toBeInTheDocument();
    });

    it("offers no Copy for a file it cannot show", async () => {
      render(<FileViewerModal />);
      open("/h/archive.zip");
      await screen.findByText(/can't be previewed/);
      expect(screen.queryByRole("button", { name: "Copy" })).toBeNull();
    });
  });

  it("passes axe accessibility scan", async () => {
    const { axe } = await import("vitest-axe");
    readFile.mockResolvedValue({ path: "/h/a.txt", content: "hello" });
    const { container } = render(<FileViewerModal />);
    open("/h/a.txt");
    await screen.findByRole("button", { name: "Copy" });
    expect(await axe(container)).toHaveNoViolations();
  });
});
