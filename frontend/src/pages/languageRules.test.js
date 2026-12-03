import assert from "node:assert/strict";
import { test } from "node:test";
import nspell from "nspell";
import russian from "dictionary-ru";
import english from "dictionary-en";
import { dictionaryIssues } from "./dictionaryCheck.js";
import { languageExercises, typingText } from "./languageBank.js";
import { languageIssues, typingMetrics } from "./languageRules.js";

test("both languages have supported and distinct choices", () => {
  for (const lang of ["ru", "en"]) {
    assert(languageExercises[lang].length >= 14);
    assert(typingText[lang].every((text) => text.length > 100));
    for (const [, prompt, options, correct, reason] of languageExercises[lang]) {
      assert(prompt && reason);
      assert.equal(new Set(options).size, options.length);
      assert(correct === null || Boolean(options[correct]));
    }
  }
});

test("checker returns localized replacements and ignores this valid question", () => {
  assert.deepEqual(languageIssues("Извените , вобщем  сдесь тихо.", "ru").map((item) => item.after), ["Извините", "", "в общем", " ", "здесь"]);
  assert.deepEqual(languageIssues("What does she go to the shop for?", "en"), []);
  assert.deepEqual(languageIssues("She go to school. I dont read alot.", "en").map((item) => item.after), ["She goes to", "don't", "a lot"]);
});

test("fixes typos, capitalization and punctuation in a Russian introduction", () => {
  const text = "превет миня зовут саша";
  const issues = languageIssues(text, "ru");
  const result = [...issues].reverse().reduce((value, item) => value.slice(0, item.start) + item.after + value.slice(item.end), text);
  assert.equal(result, "Привет, меня зовут Саша.");
  assert.deepEqual(languageIssues(result, "ru"), []);
});

test("local dictionaries suggest corrections beyond the built-in rules", () => {
  const ru = dictionaryIssues("севодня хорошая погода", "ru", nspell(russian), []);
  assert(ru.some((item) => item.before === "севодня" && item.suggestions.includes("сегодня")));
  const en = dictionaryIssues("The accomodation is close", "en", nspell(english), []);
  assert(en.some((item) => item.before === "accomodation" && item.suggestions.includes("accommodation")));
  assert.equal(dictionaryIssues("https://example.com/accomodation", "en", nspell(english), []).length, 0);
});

test("typing measures corrected text and errors on earlier keystrokes", () => {
  assert.deepEqual(typingMetrics("ёжик", "ёжики", 5, 1, 15), { speed: 3, accuracy: 80, correct: 4 });
  assert.deepEqual(typingMetrics("", "текст", 0, 0, 0), { speed: 0, accuracy: 100, correct: 0 });
});
