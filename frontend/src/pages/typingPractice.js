const alphabet = { ru: /^[а-яё]+$/iu, en: /^[a-z]+$/i };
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
