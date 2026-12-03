const rules = {
  ru: [
    [/(?<![\p{L}\p{N}])превет(?![\p{L}\p{N}])/giu, "привет", "В приветствии пишется «и»: «привет»."],
    [/(?<![\p{L}\p{N}])миня(?![\p{L}\p{N}])/giu, "меня", "Форма местоимения «я» — «меня»."],
    [/(?<![\p{L}\p{N}])помоему(?![\p{L}\p{N}])/giu, "по-моему", "Наречие «по-моему» пишется через дефис."],
    [/(?<![\p{L}\p{N}])в течении (?=(?:дня|недели|месяца|года)(?![\p{L}\p{N}]))/giu, "в течение ", "В выражении длительности используется «в течение»."],
    [/(?<![\p{L}\p{N}])извени(те)?(?![\p{L}\p{N}])/giu, (match) => match[1] ? "извините" : "извини", "Проверь написание слова «извини»."],
    [/(?<![\p{L}\p{N}])пожалуста(?![\p{L}\p{N}])/giu, "пожалуйста", "В слове пишется «й»."],
    [/(?<![\p{L}\p{N}])в(?:о{1,2})бщем(?![\p{L}\p{N}])/giu, "в общем", "Сочетание «в общем» пишется раздельно."],
    [/(?<![\p{L}\p{N}])врятли(?![\p{L}\p{N}])/giu, "вряд ли", "Частица «ли» пишется отдельно."],
    [/(?<![\p{L}\p{N}])сдесь(?![\p{L}\p{N}])/giu, "здесь", "Это слово начинается с «з»."],
    [/(?<![\p{L}\p{N}])будующий(?![\p{L}\p{N}])/giu, "будущий", "Нормативная форма — «будущий»."],
    [/(?<![\p{L}\p{N}])учавствовать(?![\p{L}\p{N}])/giu, "участвовать", "В слове нет «в» после «а»."],
  ],
  en: [
    [/\balot\b/gi, "a lot", "In this expression, a and lot are separate words."],
    [/\bdont\b/gi, "don't", "Add the apostrophe in the contraction of do not."],
    [/\bdoesnt\b/gi, "doesn't", "Add the apostrophe in the contraction of does not."],
    [/\bcant\b/g, "can't", "If you mean cannot, use an apostrophe."],
    [/\b(could|would|should) of\b/gi, (match) => match[1].toLowerCase() + " have", "Use have after a modal verb in this construction."],
    [/\bteh\b/gi, "the", "Check the order of the letters."],
    [/(?:^|(?<=[.!?]\s))I has\b/g, "I have", "Use have with I."],
    [/(?:^|(?<=[.!?]\s))(he|she) (go|like|want) to\b/gi, (match) => match[1].toLowerCase() + " " + (match[2].toLowerCase() === "go" ? "goes" : match[2].toLowerCase() + "s") + " to", "In an affirmative Present Simple sentence, use the third-person singular form."],
  ],
};

export function languageIssues(text, lang) {
  const items = [];
  const add = (regex, replacement, reason) => {
    for (const match of text.matchAll(regex)) {
      if (items.length >= 50) return;
      const before = match[0];
      let after = typeof replacement === "function" ? replacement(match) : replacement;
      if (/\p{Lu}/u.test(before[0]) && after) after = after[0].toUpperCase() + after.slice(1);
      items.push({ start: match.index, end: match.index + before.length, before, after, reason });
    }
  };
  for (const rule of rules[lang] || []) add(...rule);
  add(/[ \t]+(?=[,;:!?])/g, "", lang === "ru" ? "Перед этим знаком пробел обычно не нужен." : "A space is usually unnecessary before this punctuation mark.");
  add(/(?<=[\p{L}\p{N}])[ ]{2,}(?=[\p{L}\p{N}])/gu, " ", lang === "ru" ? "Между словами оставь один пробел." : "Keep one space between the words.");
  if (lang === "ru") {
    for (const match of text.matchAll(/(?:^|(?<=[.!?])[ \t]+)(привет|превет|здравствуйте)(?=[ \t]+(?:я|меня|миня|мы|ты)(?![\p{L}\p{N}]))/giu)) {
      const index = match.index + match[0].length;
      items.push({ start: index, end: index, before: "", after: ",", reason: "Отдели приветствие от продолжения предложения запятой." });
    }
    add(/(?<=(?:[Мм]еня|[Мм]иня) зовут )(?:саша|маша|даша|соня|петя|катя|витя|лена|анна|дима|никита|алёша)(?![\p{L}\p{N}])/gu,
      (match) => match[0][0].toUpperCase() + match[0].slice(1), "Имя человека пишется с заглавной буквы.");
    const namedIntro = /(?:меня|миня)\s+зовут\s+(?:саша|маша|даша|соня|петя|катя|витя|лена|анна|дима|никита|алёша)$/iu.exec(text.trimEnd());
    if (namedIntro) {
      const index = text.trimEnd().length;
      items.push({ start: index, end: index, before: "", after: ".", reason: "Поставь точку в конце законченного предложения." });
    }
  }
  const paragraph = lang === "ru" ? /[А-Яа-яЁё]+/g : /[A-Za-z]+/g;
  const opening = lang === "ru" ? /^\s*([а-яё])/u : /^\s*([a-z])/u;
  const first = opening.exec(text);
  if (first && (text.match(paragraph) || []).length >= 3) {
    const offset = first[0].length - 1;
    const issue = items.find((item) => item.start === offset && item.end > offset && item.after);
    if (issue) issue.after = issue.after[0].toUpperCase() + issue.after.slice(1);
    else items.push({ start: offset, end: offset + 1, before: first[1], after: first[1].toUpperCase(),
      reason: "Начни текст с заглавной буквы.", category: "capital" });
  }
  const sorted = items.sort((a, b) => a.start - b.start || b.end - a.end);
  const usable = [];
  for (const item of sorted) {
    if (!usable.length || usable.at(-1).end <= item.start) usable.push(item);
  }
  return usable.slice(0, 50);
}

export function typingMetrics(input, prompt, typed, missed, seconds) {
  const entered = Array.from(input);
  const target = Array.from(prompt);
  const correct = entered.filter((letter, index) => letter === target[index]).length;
  return { speed: seconds > 0 ? Math.round(correct / 5 * 60 / seconds) : 0,
    accuracy: typed ? Math.round((typed - missed) / typed * 100) : 100, correct };
}
