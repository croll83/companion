/**
 * Quotes in the composer: a passage becomes a Markdown blockquote (so the
 * sent message renders it apart from the user's words), several quotes in a
 * draft each get an empty line after them for the comment, and the composer
 * recognizes quoted lines to color them.
 */
import { describe, expect, it } from "vitest";
import { appendQuotes, formatQuote, isQuoteLine } from "./quote.js";

describe("formatQuote", () => {
  it("puts '> ' on every line and keeps paragraph breaks as '>'", () => {
    expect(formatQuote("  first line\nsecond\n\n\n\nnew paragraph \n")).toBe("> first line\n> second\n>\n> new paragraph");
  });

  it("normalizes Windows line ends", () => {
    expect(formatQuote("a\r\nb")).toBe("> a\n> b");
  });

  it("returns nothing for a blank passage", () => {
    expect(formatQuote(" \n ")).toBe("");
  });
});

describe("appendQuotes", () => {
  it("starts an empty draft with the quote and room for the comment", () => {
    expect(appendQuotes("", ["the answer"])).toBe("> the answer\n\n");
  });

  it("adds a quote after a comment, separated by an empty line", () => {
    expect(appendQuotes("> one\n\nmy comment", ["two"])).toBe("> one\n\nmy comment\n\n> two\n\n");
    expect(appendQuotes("my comment\n", ["two"])).toBe("my comment\n\n> two\n\n");
    expect(appendQuotes("> one\n\n", ["two"])).toBe("> one\n\n> two\n\n");
  });

  it("adds several quotes in order and skips blank ones", () => {
    expect(appendQuotes("  ", ["a", " ", "b"])).toBe("> a\n\n> b\n\n");
  });
});

describe("isQuoteLine", () => {
  it("recognizes Markdown blockquote lines only", () => {
    expect(isQuoteLine("> x")).toBe(true);
    expect(isQuoteLine(">")).toBe(true);
    expect(isQuoteLine("   > x")).toBe(true);
    expect(isQuoteLine("a > b")).toBe(false);
    expect(isQuoteLine("    > code")).toBe(false);
  });
});
