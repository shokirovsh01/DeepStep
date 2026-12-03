import topics from "./lessonBank.js";

export const levels = [
  ["start", "Базовый"], ["practice", "Средний"], ["challenge", "Сложный"],
];

const template = (title, create) => ({ title, create });
const fromLesson = (subject, ...ids) => ids.map((id) => {
  const lesson = topics[subject].lessons.find((item) => item.id === id);
  return template(lesson.title, lesson.exercise);
});
const task = (prompt, answer, unit, hint, ...steps) => ({ prompt, answer, unit, hints: [hint], ways: steps });

const reversePercent = template("Обратная задача на проценты", (a, b) => {
  const percent = 5 * a;
  const initial = 20 * b;
  const increased = initial * (1 + a / 20);
  return task(`После повышения на ${percent}% цена стала ${Math.round(increased)} сомони. Найди исходную цену.`,
    initial, "сомони", "Цена после повышения составляет (100 + p)% от исходной.",
    `Коэффициент увеличения: (100 + ${percent}) / 100.`,
    `Исходная цена: ${Math.round(increased)} · 100 / (100 + ${percent}) = ${initial} сомони.`);
});

const fractions = template("Дроби с разными знаменателями", (a, b) => {
  const d = a + 2;
  return { ...task(`Вычисли 1/${d} + 1/${d * b}. Ответ запиши дробью.`, (b + 1) / (d * b), "",
    `Приведи обе дроби к знаменателю ${d * b}.`,
    `Первая дробь равна ${b}/${d * b}.`,
    `Сложи числители: (${b} + 1)/${d * b} = ${b + 1}/${d * b}.`), correctText: (b + 1) + "/" + (d * b) };
});

const quadratic = template("Корни квадратного уравнения", (a, b) => {
  const left = a + 1, right = a + b + 2;
  return task(`Найди больший корень уравнения x² − ${left + right}x + ${left * right} = 0.`,
    right, "", "Сумма корней равна коэффициенту при x с противоположным знаком, а произведение — свободному члену.",
    `Произведение ${left * right} и сумму ${left + right} дают числа ${left} и ${right}.`,
    `Уравнение можно записать как (x − ${left})(x − ${right}) = 0. Больший корень — ${right}.`);
});

const kinetic = template("Кинетическая энергия", (a, b) => {
  const mass = 2 * a;
  return task(`Тело массой ${mass} кг движется со скоростью ${b} м/с. Найди кинетическую энергию.`,
    a * b * b, "Дж", "Используй Eₖ = mv²/2.",
    `Квадрат скорости: ${b}² = ${b * b} м²/с².`,
    `Eₖ = ${mass} · ${b * b} / 2 = ${a * b * b} Дж.`);
});

const pressure = template("Давление", (a, b) => task(
  `Сила ${a * b} Н действует перпендикулярно поверхности площадью ${b} м². Найди среднее давление.`,
  a, "Па", "Раздели перпендикулярную силу на площадь.", `p = F/S = ${a * b} / ${b} = ${a} Па.`,
));

const average = template("Средняя путевая скорость", (a, b) => {
  const first = a + 2, second = b + 4;
  const total = first + second;
  return task(`За 20 минут велосипедист проехал ${first} км, а за следующие 40 минут — ${second} км. Найди среднюю путевую скорость.`,
    total, "км/ч", "Сложи оба расстояния и раздели на всё время пути.",
    `Общий путь: ${first} + ${second} = ${total} км.`,
    `Общее время: 20 + 40 = 60 мин = 1 ч. Скорость: ${total} км / 1 ч = ${total} км/ч.`);
});

const circuit = template("Последовательное соединение", (a, b, i) => {
  const total = a + 2 * b;
  return task(`Два омических резистора ${a} Ом и ${2 * b} Ом соединены последовательно. Напряжение на всей цепи ${total * i} В. Найди силу тока.`,
    i, "А", "При последовательном соединении сопротивления складываются.",
    `R = ${a} + ${2 * b} = ${total} Ом.`,
    `I = U/R = ${total * i} / ${total} = ${i} А.`);
});

const density = template("Плотность и перевод единиц", (a, b) => task(
  `Образец объёмом ${b} см³ имеет массу ${a * b} г. Найди его плотность в кг/м³.`,
  a * 1000, "кг/м³", "Сначала найди плотность в г/см³. 1 г/см³ = 1000 кг/м³.",
  `ρ = m/V = ${a * b} / ${b} = ${a} г/см³.`,
  `После перевода единиц ρ = ${a} · 1000 = ${a * 1000} кг/м³.`,
));

const molarity = template("Молярная концентрация", (a, b) => task(
  `В ${500 * b} мл раствора содержится ${formatNumber(a * b / 20)} моль растворённого вещества. Найди молярную концентрацию.`,
  a / 10, "моль/л", "Переведи миллилитры в литры и раздели количество вещества на объём раствора.",
  `Объём: ${500 * b} мл = ${formatNumber(b / 2)} л.`, `c = n/V = ${formatNumber(a * b / 20)} / ${formatNumber(b / 2)} = ${formatNumber(a / 10)} моль/л.`,
));

const salt = template("Масса растворённого вещества", (a, b) => {
  const percent = 2 * a;
  return task(`Масса раствора ${100 * b} г, массовая доля соли ${percent}%. Сколько граммов соли в растворе?`,
    percent * b, "г", "Умножь массу раствора на долю соли, записанную дробью.",
    `Доля соли: ${percent}/100.`, `Масса соли: ${100 * b} · ${percent}/100 = ${percent * b} г.`);
});

const mix = template("Разбавление водой", (a, b) => {
  const saltMass = 2 * a * b;
  return task(`В ${100 * b} г раствора содержится ${saltMass} г соли. Добавили ${100 * b} г чистой воды. Найди массовую долю соли в процентах.`,
    a, "%", "При добавлении чистой воды масса соли сохраняется, а масса раствора увеличивается.",
    `Итоговая масса раствора: ${100 * b} + ${100 * b} = ${200 * b} г.`,
    `Доля соли: ${saltMass} / ${200 * b} · 100% = ${a}%.`);
});

const amount = template("Количество вещества в растворе", (a, b) => task(
  `Объём раствора ${250 * b} мл, молярная концентрация ${formatNumber(a / 5)} моль/л. Найди количество растворённого вещества.`,
  a * b / 20, "моль", "Вырази n из формулы c = n/V. Объём подставь в литрах.",
  `V = ${250 * b} мл = ${formatNumber(b / 4)} л.`, `n = cV = ${formatNumber(a / 5)} · ${formatNumber(b / 4)} = ${formatNumber(a * b / 20)} моль.`,
));

const composition = template("Суммарный подсчёт атомов", (a, b) => task(
  `Сколько атомов кислорода всего содержат ${a} молекул CO₂ и ${b} молекул H₂O?`,
  2 * a + b, "атомов O", "В CO₂ два атома кислорода на молекулу, а в H₂O — один.",
  `CO₂ даёт ${a} · 2 = ${2 * a} атомов кислорода.`,
  `H₂O даёт ${b} · 1 = ${b}. Всего: ${2 * a} + ${b} = ${2 * a + b}.`,
));

const bank = {
  algebra: { start: fromLesson("algebra", "fractions", "linear"), practice: [fractions, ...fromLesson("algebra", "function", "systems")],
    challenge: [quadratic, reversePercent, fractions] },
  physics: { start: fromLesson("physics", "speed", "newton", "ohm"), practice: [pressure, kinetic, density],
    challenge: [average, circuit, density] },
  chemistry: { start: fromLesson("chemistry", "atoms", "percent", "molar"), practice: [molarity, salt, composition],
    challenge: [mix, amount, composition] },
};

export const subjects = Object.fromEntries(Object.keys(bank).map((id) => [id, topics[id].name]));

export function makeWorksheet(subject, level, seed) {
  const random = Math.abs(Math.trunc(seed)) % 997;
  const pool = bank[subject][level];
  const worksheet = [];
  const used = new Set();
  for (let index = 0; worksheet.length < 5 && index < 50; index++) {
    const entry = pool[(index + random) % pool.length];
    const a = 2 + (random + index) % 12;
    const b = 2 + (random * 7 + index * 5) % 11;
    const c = 2 + (random + index * 3) % 7;
    const exercise = entry.create(a, b, c);
    if (!used.has(exercise.prompt)) {
      used.add(exercise.prompt);
      worksheet.push({ ...exercise, topic: entry.title });
    }
  }
  return worksheet;
}

export function numberInput(raw) {
  if (typeof raw !== "string") return null;
  const text = raw.trim().replaceAll("−", "-").replaceAll(",", ".");
  const part = "[+-]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)";
  const valid = new RegExp("^(" + part + ")(?:\\s*/\\s*(" + part + "))?$").exec(text);
  if (!valid) return null;
  const value = Number(valid[1]) / (valid[2] === undefined ? 1 : Number(valid[2]));
  return Number.isFinite(value) ? value : null;
}

export function correctAnswer(answer, expected) {
  const value = numberInput(answer);
  return value !== null && Math.abs(value - expected) <= 1e-9 * Math.max(1, Math.abs(expected));
}

export function formatNumber(value) {
  return new Intl.NumberFormat("ru", { maximumSignificantDigits: 10 }).format(Object.is(value, -0) ? 0 : value);
}
