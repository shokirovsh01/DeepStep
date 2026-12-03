export const dictationPhrases = {
  ru: [
    "Ребята, возьмите тетради и запишите число.",
    "Привет, меня зовут Саша.",
    "Когда дождь закончился, мы пошли гулять.",
    "К счастью, автобус приехал вовремя.",
    "На столе лежали яблоки, груши и сливы.",
    "Я не знал, что библиотека сегодня закрыта.",
    "В течение недели мы готовились к выставке.",
    "По-моему, это хороший способ проверить ответ.",
  ],
  en: [
    "Hello, my name is Sam.",
    "When the rain stopped, we went for a walk.",
    "I don't know where my keys are.",
    "Could you show me the way to the station?",
    "We bought apples, pears, and plums.",
    "Maya was reading when the lights went out.",
    "Please bring your notebook to class tomorrow.",
    "It's a good idea to check your answer.",
  ],
};

export function compareDictation(input, reference) {
  const tidy = (text) => text.normalize("NFC").replace(/[‘’]/gu, "'").replace(/\s+/gu, " ").trim();
  const tokens = (text) => tidy(text).match(/[\p{L}\p{N}]+(?:[-'][\p{L}\p{N}]+)*|[^\s]/gu) || [];
  const typed = tokens(input), expected = tokens(reference);
  const word = /^[\p{L}\p{N}]/u;
  function replaceCost(actual, wanted) {
    if (actual === wanted) return 0;
    return word.test(actual) === word.test(wanted) ? 1 : 3;
  }
  const rows = Array.from({ length: expected.length + 1 }, (_, i) =>
    Array.from({ length: typed.length + 1 }, (_, j) => i === 0 ? j : j === 0 ? i : 0));
  for (let i = 1; i <= expected.length; i++) {
    for (let j = 1; j <= typed.length; j++) {
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1,
        rows[i - 1][j - 1] + replaceCost(typed[j - 1], expected[i - 1]));
    }
  }
  const marks = [];
  let i = expected.length, j = typed.length;
  while (i || j) {
    const identical = i && j && expected[i - 1] === typed[j - 1];
    if (identical || (i && j && rows[i][j] === rows[i - 1][j - 1] + replaceCost(typed[j - 1], expected[i - 1]))) {
      if (!identical) marks.push([typed[j - 1], expected[i - 1]]);
      i--; j--;
    } else if (i && rows[i][j] === rows[i - 1][j] + 1) {
      marks.push(["", expected[--i]]);
    } else {
      marks.push([typed[--j], ""]);
    }
  }
  return { exact: tidy(input) === tidy(reference), marks: marks.reverse() };
}
