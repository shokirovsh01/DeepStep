const alphabet = { ru: /^[а-яё]+$/iu, en: /^[a-z]+$/i };

const shortWords = {
  ru: "это как так что уже или ещё даже чтобы когда тогда потом между очень снова можно нужно любой каждый новый много первый второй другой такой снова всегда редко рядом выше ниже лучше скоро день свет мир путь снег ива дом поле лес луна звезда письмо друг семья работа время дело урок ответ мысль город школа книга язык звук слово строка утро берег вода сад окно дверь голос воздух шаг цвет",
  en: "the and for you with from this that they have will when where other first still over time work most some more make keep good just even only back after while before every life find know think read write small great green clear open close light world change house start music learn again study story move next place school night morning friend road river sound today",
};

export const typingModes = [
  ["time", "На время"], ["words", "По словам"], ["passage", "Отрывки"], ["custom", "Свой текст"], ["practice", "Слабые клавиши"],
];
export const durations = [15, 30, 60, 120];
export const wordCounts = [10, 25, 50, 100];
export const defaultTypingOptions = {
  mode: "time", duration: 30, count: 25, punctuation: false, numbers: false, strict: false, text: "",
};

export function normalizeTypingText(text) {
  return text.normalize("NFC").replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, "-").trim().split(/\s+/u).filter(Boolean);
}

export function nextPassage(texts,seen,random=Math.random){
  const ids=texts.map((_,i)=>i);
  const remaining=ids.filter(i=>!seen.includes(i));
  const choices=remaining.length?remaining:ids.filter(i=>i!==seen.at(-1));
  const index=choices[Math.floor(random()*choices.length)]??0;
  return {words:normalizeTypingText(texts[index]),seen:[...(remaining.length?seen:[]),index]};
}

export function makeTypingWords(texts, lang, options, problems, random = Math.random) {
  if (options.mode === "custom") return normalizeTypingText(options.text);
  if (options.mode === "passage") return normalizeTypingText(texts[Math.floor(random() * texts.length)]);
  if (options.mode === "practice") return normalizeTypingText(focusedText(texts, lang, problems, random)).slice(0, options.count);

  const pool = [...new Set((shortWords[lang] + " " + texts.join(" ") + " " + extraWords[lang]).toLowerCase()
    .split(/[^\p{L}]+/u).filter((word) => alphabet[lang].test(word) && word.length > 1))];
  const count = options.mode === "time" ? options.duration * 6 : options.count;
  return Array.from({ length: count }, (_, index) => {
    const position=index%pool.length;
    const pick=position+Math.floor(random()*(pool.length-position));
    [pool[position],pool[pick]]=[pool[pick],pool[position]];
    if(index && !position && pick===pool.length-1 && pool.length>1)
      [pool[0],pool[1]]=[pool[1],pool[0]];
    let word = options.numbers && index % 8 === 5 ? String(10 + Math.floor(random() * 990)) : pool[position];
    if (options.punctuation) {
      if (index % 8 === 0) word = word[0].toUpperCase() + word.slice(1);
      if (index % 8 === 7 || index === count - 1) word += ".";
      else if (index % 8 === 3) word += ",";
    }
    return word;
  });
}

export function editTyping(round, words, value, strict, lang) {
  const chunks = value.normalize("NFC").split(/\s/u);
  const entries = round.entries.slice();
  let { typed, missed, keyStats, errorWords } = round;
  let lastWrong = false;
  let complete = false;

  for (const [chunkIndex, chunk] of chunks.entries()) {
    const index = entries.length - 1;
    const expected = Array.from(words[index]);
    const before = Array.from(entries[index]);
    const previousMisses = missed;
    const after = Array.from(chunk).slice(0, expected.length + 8);
    let shared = 0;
    while (shared < before.length && before[shared] === after[shared]) shared++;
    const accepted = after.slice(0, shared);
    for (const letter of after.slice(shared)) {
      const position = accepted.length;
      const correct = letter === expected[position];
      keyStats = trackKeys(keyStats, expected, [letter], position, lang);
      typed++;
      lastWrong = !correct;
      if (lastWrong) missed++;
      if (correct || !strict) accepted.push(letter);
    }
    entries[index] = accepted.join("");
    const last = index === words.length - 1;
    const atDelimiter = chunkIndex < chunks.length - 1 && accepted.length > 0;
    const matches = entries[index] === words[index];
    if (atDelimiter) {
      typed++;
      lastWrong = accepted.length !== expected.length;
      if (lastWrong) missed++;
    }
    if (missed > previousMisses && !errorWords.includes(words[index])) errorWords = [...errorWords, words[index]];
    if (last && (accepted.length >= expected.length || (atDelimiter && !strict))) {
      complete = true;
      break;
    }
    if (!atDelimiter || (strict && !matches)) break;
    entries.push("");
  }

  return { ...round, entries, typed, missed, keyStats, errorWords, lastWrong, complete };
}

export function typingScore(words, round, seconds) {
  let correct = 0;
  let incorrect = 0;
  let extra = 0;
  let skipped = 0;
  let scoring = 0;
  let raw = 0;
  const mistakes = [...round.errorWords];
  round.entries.forEach((input, index) => {
    const typed = Array.from(input);
    const target = Array.from(words[index]);
    const submitted = index < round.entries.length - 1;
    let matching = 0;
    typed.forEach((letter, position) => { if (letter === target[position]) matching++; });
    correct += matching;
    extra += Math.max(0, typed.length - target.length);
    incorrect += Math.min(typed.length, target.length) - matching;
    if (submitted || round.complete) skipped += Math.max(0, target.length - typed.length);
    if (input !== words[index] && (submitted || typed.length) && !mistakes.includes(words[index])) mistakes.push(words[index]);
    raw += typed.length + Number(submitted);
    if (matching === typed.length && (input === words[index] || (!submitted && !round.complete))) {
      scoring += matching + Number(submitted);
    }
  });
  const rate = 12 / Math.max(1, seconds);
  return { speed: Math.round(scoring * rate), raw: Math.round(raw * rate),
    accuracy: round.typed ? Math.round(100 * (round.typed - round.missed) / round.typed) : 100,
    correct, incorrect, extra, skipped, mistakes };
}

const extraWords = {
  ru: "ёжик щётка щавель шалаш шёлк чайка чашка вьюга муравьи жираф пальцы цирк яхта ёлка счастье ручей ручка чертёж ёмкость ущелье борщ подъезд рыжий шорох фокус фраза",
  en: "quiz quick quiet quote queen zebra zero zipper jacket jacket joy jump fox next extra text exact exercise sharp brush rhythm phrase school right ghost bright think enough through",
};

export function trackKeys(current, target, inserted, start, lang) {
  const next = { ...current };
  inserted.forEach((letter, index) => {
    const position = start + index;
    const expected = target[position]?.toLowerCase();
    if (!expected || !alphabet[lang].test(expected)) return;
    const keys = [expected];
    const previous = target[position - 1]?.toLowerCase();
    if (previous && alphabet[lang].test(previous)) keys.push(previous + expected);
    for (const key of keys) {
      const stats = next[key] || [0, 0];
      next[key] = [stats[0] + 1, stats[1] + Number(letter.toLowerCase() !== expected)];
    }
  });
  return next;
}

export function combineKeys(previous, current) {
  const combined = { ...previous };
  Object.entries(current).forEach(([key, [attempts, mistakes]]) => {
    const old = combined[key] || [0, 0];
    combined[key] = [old[0] + attempts, old[1] + mistakes];
  });
  return combined;
}

export function weakKeys(data) {
  return Object.entries(data).filter(([, [, mistakes]]) => mistakes)
    .sort((a, b) => b[1][1] - a[1][1] || b[1][1] / b[1][0] - a[1][1] / a[1][0]);
}

export function focusedText(texts, lang, list, random = Math.random) {
  const words = [...new Set((texts.join(" ") + " " + extraWords[lang]).toLowerCase().split(/[^\p{L}]+/u)
    .filter((word) => alphabet[lang].test(word) && word.length >= 2))];
  const priorities = list.slice(0, 8).map(([key]) => key);
  const relevant = words.filter((word) => priorities.some((key) => word.includes(key)));
  if (!relevant.length) return "";
  const result = [];
  while (result.length < 145) {
    const choices = result.length % 4 === 3 ? words : relevant;
    const choice = choices[Math.floor(random() * choices.length)];
    if (choice !== result.at(-1) || choices.length === 1) result.push(choice);
    else result.push(choices[(choices.indexOf(choice) + 1) % choices.length]);
  }
  return result.join(" ");
}
