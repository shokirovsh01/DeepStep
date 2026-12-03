export function dictionaryIssues(text, lang, dictionary, rules) {
  const tokens = lang === "ru" ? /[А-Яа-яЁё]+/gu : /[A-Za-z]+(?:['’][A-Za-z]+)*/g;
  const ignored = [...text.matchAll(/(?:https?:\/\/|www\.)\S+|\b[\w.+-]+@[\w.-]+\b/gi)];
  const cache = new Map();
  const result = [];
  for (const match of text.matchAll(tokens)) {
    if (result.length >= 20) break;
    const before = match[0], start = match.index, end = start + before.length;
    if (before.length < 2 || before.length > 28 || before === before.toUpperCase()) continue;
    if (ignored.some((item) => item.index < end && item.index + item[0].length > start)) continue;
    if (rules.some((item) => item.category !== "capital" && item.start < end && item.end > start)) continue;
    const word = before.replaceAll("’", "'");
    if (dictionary.correct(word)) continue;
    if (/^\p{Lu}/u.test(before) && text.slice(0, start).trim()) continue;
    if (!cache.has(word)) cache.set(word, dictionary.suggest(word).slice(0, 4));
    const capital = /^\p{Lu}/u.test(before) || rules.some((item) => item.category === "capital" && item.start === start);
    const suggestions = [...new Set(cache.get(word).map((value) => capital ? value[0].toUpperCase() + value.slice(1) : value))];
    result.push({ start, end, before, suggestions, category: "spelling",
      reason: suggestions.length ? "Возможная опечатка. Выбери подходящее слово." : "Слово не найдено в словаре. Проверь написание." });
  }
  return result;
}
