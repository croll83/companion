// @vitest-environment jsdom
/**
 * Side questions ("/btw"): the "/btw" parser, the store actions (add, stream,
 * finish, error, cap, clear) and the panel above the composer (question,
 * "Thinking…", the streamed or final answer, the reason when there is none,
 * Close). They are kept apart from the conversation. Real store.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { useStore } from "../store.js";
import { SideQuestionPanel, sideQuestionText } from "./SideQuestionPanel.js";

const S = "s1";
const state = () => useStore.getState();

beforeEach(() => {
  state().clearSideQuestions(S);
});

describe("side questions", () => {
  it("reads /btw messages and leaves the others", () => {
    expect(sideQuestionText("/btw che colore?")).toBe("che colore?");
    expect(sideQuestionText("  /BTW\nriga due ")).toBe("riga due");
    expect(sideQuestionText("/btw")).toBe("");
    expect(sideQuestionText("/btwx no")).toBeNull();
    expect(sideQuestionText("ciao /btw")).toBeNull();
  });

  it("keeps questions with streamed and final answers, errors, and the last ten", () => {
    state().addSideQuestion(S, "a", "q1");
    state().appendSideQuestionDelta(S, "a", "Ver");
    state().appendSideQuestionDelta(S, "a", "de");
    expect(state().sideQuestions.get(S)?.[0]).toMatchObject({ answer: "Verde", status: "pending" });
    state().finishSideQuestion(S, "a", { answer: "Verde." });
    state().appendSideQuestionDelta(S, "a", "late");
    expect(state().sideQuestions.get(S)?.[0]).toMatchObject({ answer: "Verde.", status: "done" });
    state().addSideQuestion(S, "b", "q2");
    state().finishSideQuestion(S, "b", { error: "not running" });
    expect(state().sideQuestions.get(S)?.[1]).toMatchObject({ status: "error", error: "not running" });
    state().finishSideQuestion(S, "zzz", { answer: "x" });
    state().appendSideQuestionDelta("other", "a", "x");
    for (let i = 0; i < 12; i++) state().addSideQuestion(S, `n${i}`, `q${i}`);
    expect(state().sideQuestions.get(S)).toHaveLength(10);
    expect(state().sideQuestions.get(S)?.[0].id).toBe("n2");
  });

  it("renders nothing closed and empty, then the questions with their state, and closes", () => {
    const onClose = vi.fn();
    const { container, rerender } = render(<SideQuestionPanel sessionId={S} open={false} canAsk onAsk={() => {}} onClose={onClose} />);
    expect(container).toBeEmptyDOMElement();
    act(() => {
      state().addSideQuestion(S, "a", "Che colore?");
      state().addSideQuestion(S, "b", "E poi?");
      state().addSideQuestion(S, "c", "Altro?");
      state().finishSideQuestion(S, "a", { answer: "Verde" });
      state().finishSideQuestion(S, "b", { error: "The session is not running" });
    });
    rerender(<SideQuestionPanel sessionId={S} open={false} canAsk onAsk={() => {}} onClose={onClose} />);
    expect(screen.getByText("Che colore?")).toBeInTheDocument();
    expect(screen.getByText("Verde")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("not running");
    expect(screen.getByRole("status")).toHaveTextContent("Thinking…");
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(state().sideQuestions.get(S)).toBeUndefined();
    expect(onClose).toHaveBeenCalled();
  });

  // The panel has its own field: questions never go through the main composer.
  it("asks from its own field when open, and not while the session is down", () => {
    const onAsk = vi.fn();
    const { rerender } = render(<SideQuestionPanel sessionId={S} open canAsk onAsk={onAsk} onClose={() => {}} />);
    const field = screen.getByLabelText("Side question");
    expect(field).toHaveFocus();
    expect(screen.getByRole("button", { name: "Ask" })).toBeDisabled();
    fireEvent.change(field, { target: { value: "  quanto manca?  " } });
    fireEvent.submit(field.closest("form")!);
    expect(onAsk).toHaveBeenCalledWith("quanto manca?");
    expect(field).toHaveValue("");
    rerender(<SideQuestionPanel sessionId={S} open canAsk={false} onAsk={onAsk} onClose={() => {}} />);
    fireEvent.change(field, { target: { value: "x" } });
    fireEvent.submit(field.closest("form")!);
    expect(onAsk).toHaveBeenCalledTimes(1);
    expect(field).toHaveAttribute("placeholder", "The session is not running");
  });

  it("passes axe accessibility scan", async () => {
    const { axe } = await import("vitest-axe");
    act(() => {
      state().addSideQuestion(S, "a", "Che colore?");
      state().finishSideQuestion(S, "a", { answer: "Verde" });
    });
    const { container } = render(<SideQuestionPanel sessionId={S} open canAsk onAsk={() => {}} onClose={() => {}} />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
