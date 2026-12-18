import assert from "node:assert/strict";
import { test } from "node:test";
import { combineKeys, defaultTypingOptions, editTyping, focusedText, makeTypingWords, trackKeys, typingScore, weakKeys } from "./typingPractice.js";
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

const startRound = { entries: [""], typed: 0, missed: 0, keyStats: {}, errorWords: [], complete: false };

test("words advance independently, count added and skipped letters, and remember fixed typos", () => {
  const words = ["alpha", "rain", "wind", "drop"];
  let result = editTyping(startRound, words, "alx", false, "en");
  result = editTyping(result, words, "alpha ", false, "en");
  result = editTyping(result, words, "rainn ", false, "en");
  result = editTyping(result, words, "win ", false, "en");
  result = editTyping(result, words, "drop", false, "en");
  assert.deepEqual(result.entries, ["alpha", "rainn", "win", "drop"]);
  assert(result.complete);
  const score = typingScore(words, result, 12);
  assert.equal(score.speed, 10);
  assert.equal(score.raw, 20);
  assert.equal(score.extra, 1);
  assert.equal(score.skipped, 1);
  assert.equal(score.correct, 16);
  assert.deepEqual(score.mistakes, ["alpha", "rain", "wind"]);
  assert(score.accuracy < 100);
});

test("strict mode counts wrong presses without advancing the caret or skipping a word", () => {
  const words = ["луна", "ночь"];
  let result = editTyping(startRound, words, "ло", true, "ru");
  assert.deepEqual(result.entries, ["л"]);
  assert.equal(result.missed, 1);
  result = editTyping(result, words, "л ", true, "ru");
  assert.deepEqual(result.entries, ["л"]);
  result = editTyping(result, words, "луна ", true, "ru");
  assert.deepEqual(result.entries, ["луна", ""]);
  result = editTyping(result, words, "ночь", true, "ru");
  assert(result.complete);
  assert.deepEqual(result.errorWords, ["луна"]);
});

test("generated modes apply punctuation and numbers, and custom mode normalizes keyboard punctuation", () => {
  const prompt = ["Прочитай текст. Задай вопрос."];
  const options = { ...defaultTypingOptions, mode: "words", count: 10, punctuation: true, numbers: true };
  const words = makeTypingWords(prompt, "ru", options, [], () => 0);
  assert.equal(words.length, 10);
  assert.match(words.join(" "), /^[А-ЯЁ].*\d{2}.*\.$/);
  assert.deepEqual(makeTypingWords(prompt, "ru", { ...options, mode: "custom", text: "  Я\nпишу — «тест».  " }, []),
    ["Я", "пишу", "-", "«тест»."]);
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
