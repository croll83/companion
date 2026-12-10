// @vitest-environment jsdom
/**
 * The generic on/off setting (SettingSwitch) and the Prompt suggestions
 * switch built on it: renders label, state and explanation; saves the one
 * field at once and takes the server's answer; rolls back with the reason on
 * a refused save. The API is mocked.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { useState } from "react";

const mockApi = vi.hoisted(() => ({ updateSettings: vi.fn() }));
vi.mock("../api.js", () => ({ api: mockApi }));

import { PromptSuggestionsToggle } from "./CompanionMcpToggle.js";
import { SettingSwitch } from "./SettingSwitch.js";

function Harness({ initial = true }: { initial?: boolean }) {
  const [on, setOn] = useState(initial);
  return <PromptSuggestionsToggle enabled={on} onChange={setOn} />;
}

beforeEach(() => {
  mockApi.updateSettings.mockReset();
});

describe("SettingSwitch / PromptSuggestionsToggle", () => {
  it("renders the prompt suggestions switch with its explanation", () => {
    render(<Harness />);
    const sw = screen.getByRole("switch", { name: /Prompt suggestions/ });
    expect(sw).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText(/Requires Claude Code: Codex does not offer it/)).toBeInTheDocument();
  });

  it("saves the field and keeps the server's answer", async () => {
    mockApi.updateSettings.mockResolvedValue({ promptSuggestionsEnabled: false });
    render(<Harness />);
    fireEvent.click(screen.getByRole("switch", { name: /Prompt suggestions/ }));
    await waitFor(() => expect(mockApi.updateSettings).toHaveBeenCalledWith({ promptSuggestionsEnabled: false }));
    expect(screen.getByRole("switch", { name: /Prompt suggestions/ })).toHaveAttribute("aria-checked", "false");
  });

  it("rolls back and shows why when the save is refused", async () => {
    mockApi.updateSettings.mockImplementation(async () => { throw new Error("promptSuggestionsEnabled must be a boolean"); });
    render(<Harness initial={false} />);
    fireEvent.click(screen.getByRole("switch", { name: /Prompt suggestions/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("must be a boolean");
    expect(screen.getByRole("switch", { name: /Prompt suggestions/ })).toHaveAttribute("aria-checked", "false");
  });

  it("works for any boolean setting", async () => {
    const onChange = vi.fn();
    mockApi.updateSettings.mockResolvedValue({});
    render(<SettingSwitch setting="companionMcpEnabled" label="X" enabled={false} onChange={onChange}>help</SettingSwitch>);
    fireEvent.click(screen.getByRole("switch", { name: /X/ }));
    await waitFor(() => expect(mockApi.updateSettings).toHaveBeenCalledWith({ companionMcpEnabled: true }));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("passes axe accessibility scan", async () => {
    const { axe } = await import("vitest-axe");
    const { container } = render(<Harness />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
