import assert from "node:assert/strict";
import { test } from "node:test";
import { combineKeys, focusedText, trackKeys, weakKeys } from "./typingPractice.js";
import { cardFromIssue, sameWord } from "./vocabularyCard.js";

test("records expected keys and letter pairs, even when the user corrects an earlier mistake", () => {
  const target = Array.from("Меня зовут");
  let sample = trackKeys({}, target, Array.from("Ми"), 0, "ru");
  sample = trackKeys(sample, target, ["е"], 1, "ru");
  assert.deepEqual(sample.е, [2, 1]);
  assert.deepEqual(sample.ме, [2, 1]);
  assert.deepEqual(weakKeys(combineKeys({}, sample)).map(([key]) => key), ["е", "ме"]);
  assert.match(focusedText(["Меня зовут Маша."], "ru", weakKeys(sample), () => 0), /меня/);
});

test("uses only a short masked context and keeps exact spelling", () => {
  const text = "До встречи. Превет, ребята!";
  const start = text.indexOf("Превет");
  const payload = cardFromIssue(text, "ru", {start, end: start + 6, reason: "Пишется через и."}, "Привет");
  assert.deepEqual(payload, { language: "ru", word: "Привет", example: "___, ребята!", rule: "Пишется через и." });
  assert.equal(cardFromIssue(text, "ru", {start, end: start + 6}, "."), null);
  assert(sameWord("  Don't ", "don’t"));
  assert(!sameWord("елка", "ёлка"));
});
