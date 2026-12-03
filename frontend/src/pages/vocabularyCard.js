import { languageIssues } from "./languageRules.js";

const terms = { ru: /^[А-Яа-яЁё]+(?:[ -][А-Яа-яЁё]+)*$/, en: /^[A-Za-z]+(?:[ '’-][A-Za-z]+)*$/ };

export function cardFromIssue(text, language, issue, after) {
  const word = after.trim();
  if (word.length < 2 || word.length > 70 || !terms[language].test(word)) return null;
  const leading = text.slice(Math.max(0, issue.start - 65), issue.start);
  const trailing = text.slice(issue.end, issue.end + 75);
  const before = leading.split(/[.!?\r\n]/).at(-1);
  const end = trailing.split(/(?<=[.!?\r\n])/u)[0] || "";
  const context = before + text.slice(issue.start, issue.end) + end;
  const start = before.length;
  const finish = start + issue.end - issue.start;
  const neighbors = languageIssues(context, language).filter((item) => item.end <= start || item.start >= finish);
  const edits = [...neighbors, { start, end: finish, after: "___" }].sort((a, b) => b.start - a.start || b.end - a.end);
  const example = edits.reduce((value, item) => value.slice(0, item.start) + item.after + value.slice(item.end), context).trim();
  return { language, word, example, rule: issue.reason };
}

export function sameWord(guess, expected) {
  const normalize = (word) => word.normalize("NFC").trim().replace(/\s+/g, " ").replaceAll("’", "'").toLowerCase();
  return normalize(guess) === normalize(expected);
}
