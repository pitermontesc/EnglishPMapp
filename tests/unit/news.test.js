import { describe, it, expect } from "vitest";
import { newsOf } from "../../src/core/news.js";

const found = [{ url: "https://www.example.com/robot-chef/", title: "A robot chef" }, { url: "https://news.example.org/moon", title: "Moon water" }];

describe("the news a story is based on", () => {
  it("keeps the article Claude names when the search found it", () => {
    expect(newsOf({ title: "Robot cooks dinner", url: "https://www.example.com/robot-chef", site: "Example" }, found))
      .toEqual({ title: "Robot cooks dinner", url: "https://www.example.com/robot-chef/", site: "Example" });
  });
  it("never keeps an address the search did not return", () => {
    expect(newsOf({ title: "Made up", url: "https://fake.example.net/x" }, found)).toBeUndefined();
  });
  it("has no link without a search, or with only unsafe addresses", () => {
    expect(newsOf({ title: "x", url: "https://a.example/b" }, [])).toBeUndefined();
    expect(newsOf(undefined, [{ url: "javascript:alert(1)", title: "x" }])).toBeUndefined();
  });
});
