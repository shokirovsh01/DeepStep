import assert from "node:assert/strict";
import { test } from "node:test";
import { compareDictation } from "./dictationText.js";

test("matches Cyrillic text but flags an omitted comma and case error", () => {
  assert(compareDictation("Привет,  меня зовут Саша.", "Привет, меня зовут Саша.").exact);
  const review = compareDictation("привет меня зовут Саша.", "Привет, меня зовут Саша.");
  assert(!review.exact);
  assert.deepEqual(review.marks, [["привет", "Привет"], ["", ","]]);
});

test("accepts typographic English apostrophes and tracks extra words", () => {
  assert(compareDictation("I don’t know.", "I don't know.").exact);
  assert.deepEqual(compareDictation("I really don't know.", "I don't know.").marks, [["really", ""]]);
  assert.deepEqual(compareDictation("Hi , there.", "Hi, there.").marks, []);
  assert(!compareDictation("Hi , there.", "Hi, there.").exact);
});
