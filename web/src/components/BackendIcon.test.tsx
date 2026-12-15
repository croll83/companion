// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { axe } from "vitest-axe";
import { BackendIcon, FeedBackend } from "./BackendIcon.js";

describe("BackendIcon", () => {
  // A scoped feed must never change the identity of a different sidebar row.
  it("uses the nearest feed unless the row specifies its own backend", () => {
    render(<FeedBackend value="codex"><BackendIcon /><BackendIcon backend="claude" /></FeedBackend>);
    expect(screen.getByRole("img", { name: "Codex" }).firstElementChild?.getAttribute("style")).toContain("codex.svg");
    expect(screen.getByRole("img", { name: "Anthropic · Claude Code" }).firstElementChild?.getAttribute("style")).toContain("anthropic.svg");
  });

  // Moving from streaming to idle removes the animation, even for a reused node.
  it("restores the local mark after generation without adding repeated accessible names", () => {
    const { container, rerender } = render(<BackendIcon backend="local" size="avatar" busy />);
    expect(container.querySelectorAll(".reply-burst path")).toHaveLength(12);
    expect(screen.queryByRole("img")).toBeNull();
    rerender(<BackendIcon backend="local" size="avatar" />);
    expect(container.querySelector(".reply-burst")).toBeNull();
    expect(container.querySelector("img")?.getAttribute("src")).toBe("/backends/vllm.svg");
  });

  // Animations are decorative. Badges have a stable text equivalent.
  it("passes axe accessibility checks for logos and activity", async () => {
    const { container } = render(<div><BackendIcon /><BackendIcon backend="codex" />
      <BackendIcon backend="local" /><BackendIcon busy size="status" /></div>);
    expect(await axe(container)).toHaveNoViolations();
  });
});
