export const formulaBank = [
  { id: "linear", subject: "algebra", title: "Линейное уравнение", formula: "x = (c − b) / a", condition: "Для ax + b = c при a ≠ 0.",
    fields: ["a", "b", "c"], example: [2, 3, 11], calculate: ([a, b, c]) => a !== 0 ? (c - b) / a : null },
  { id: "percent", subject: "algebra", title: "Процент от числа", formula: "y = xp / 100", condition: "p — проценты, x — исходное число.",
    fields: ["Число x", "Процент p"], example: [200, 15], calculate: ([x, p]) => x * p / 100 },
  { id: "discriminant", subject: "algebra", title: "Дискриминант", formula: "D = b² − 4ac", condition: "Для ax² + bx + c = 0 при a ≠ 0.",
    fields: ["a", "b", "c"], example: [1, -5, 6], calculate: ([a, b, c]) => a !== 0 ? b*b - 4*a*c : null },
  { id: "average", subject: "physics", title: "Средняя путевая скорость", formula: "v = s / t", condition: "Весь путь s делится на всё время t, включая остановки. t > 0.",
    fields: ["Путь, м", "Время, с"], example: [60, 12], unit: "м/с", calculate: ([s, t]) => s >= 0 && t > 0 ? s / t : null },
  { id: "newton", subject: "physics", title: "Второй закон Ньютона", formula: "a = F / m", condition: "В одной оси F — проекция равнодействующей, m — постоянная положительная масса.",
    fields: ["Сила, Н", "Масса, кг"], example: [6, 2], unit: "м/с²", calculate: ([f, m]) => m > 0 ? f / m : null },
  { id: "ohm", subject: "physics", title: "Закон Ома", formula: "I = U / R", condition: "Для омического участка при постоянной температуре и R > 0.",
    fields: ["Напряжение, В", "Сопротивление, Ом"], example: [12, 4], unit: "А", calculate: ([u, r]) => r > 0 ? u / r : null },
  { id: "kinetic", subject: "physics", title: "Кинетическая энергия", formula: "Eₖ = mv² / 2", condition: "Для классической механики при m > 0.",
    fields: ["Масса, кг", "Скорость, м/с"], example: [2, 3], unit: "Дж", calculate: ([m, v]) => m > 0 ? m * v*v / 2 : null },
  { id: "density", subject: "physics", title: "Плотность", formula: "ρ = m / V", condition: "Масса m и ненулевой объём V одного образца.",
    fields: ["Масса, кг", "Объём, м³"], example: [4, 0.002], unit: "кг/м³", calculate: ([m, v]) => m >= 0 && v > 0 ? m / v : null },
  { id: "pressure", subject: "physics", title: "Давление", formula: "p = F / S", condition: "F — модуль перпендикулярной силы, S — площадь поверхности, S > 0.",
    fields: ["Сила, Н", "Площадь, м²"], example: [20, 4], unit: "Па", calculate: ([f, s]) => f >= 0 && s > 0 ? f / s : null },
  { id: "mass", subject: "chemistry", title: "Масса вещества", formula: "m = nM", condition: "Для количества n в молях и молярной массы M в г/моль.",
    fields: ["Количество, моль", "Молярная масса, г/моль"], example: [2, 18], unit: "г", calculate: ([n, m]) => n >= 0 && m > 0 ? n * m : null },
  { id: "fraction", subject: "chemistry", title: "Массовая доля", formula: "w = (m₁ / m) · 100%", condition: "Масса компонента m₁ не превосходит положительную массу раствора m.",
    fields: ["Масса компонента, г", "Масса раствора, г"], example: [12, 300], unit: "%", calculate: ([part, total]) => part >= 0 && part <= total && total > 0 ? part / total * 100 : null },
  { id: "molarity", subject: "chemistry", title: "Молярная концентрация", formula: "c = n / V", condition: "n — количество растворённого вещества, V — положительный объём раствора.",
    fields: ["Количество, моль", "Объём, л"], example: [0.4, 2], unit: "моль/л", calculate: ([n, v]) => n >= 0 && v > 0 ? n / v : null },
];

export const conversions = {
  length: { title: "Длина", units: { "мм": 0.001, "см": 0.01, "м": 1, "км": 1000 } },
  area: { title: "Площадь", units: { "мм²": 0.000001, "см²": 0.0001, "м²": 1, "га": 10000, "км²": 1000000 } },
  volume: { title: "Объём", units: { "мл": 0.000001, "л": 0.001, "см³": 0.000001, "м³": 1 } },
  mass: { title: "Масса", units: { "мг": 0.000001, "г": 0.001, "кг": 1, "т": 1000 } },
  speed: { title: "Скорость", units: { "м/с": 1, "км/ч": 1 / 3.6 } },
  time: { title: "Время", units: { "с": 1, "мин": 60, "ч": 3600 } },
  temperature: { title: "Температура", units: { "°C": 0, "°F": 0, "K": 0 } },
};

export function convertUnit(value, kind, from, to) {
  if (!Number.isFinite(value)) return null;
  if (kind !== "temperature") {
    const units = conversions[kind]?.units;
    if (!units || !Object.hasOwn(units, from) || !Object.hasOwn(units, to) || value < 0) return null;
    return value * units[from] / units[to];
  }
  const toKelvin = { "°C": (v) => v + 273.15, "°F": (v) => (v - 32) / 1.8 + 273.15, K: (v) => v };
  const fromKelvin = { "°C": (v) => v - 273.15, "°F": (v) => (v - 273.15) * 1.8 + 32, K: (v) => v };
  const kelvin = toKelvin[from]?.(value);
  if (!Number.isFinite(kelvin) || kelvin < -1e-10) return null;
  const result = fromKelvin[to]?.(Math.max(0, kelvin));
  return Math.abs(result) < 1e-10 ? 0 : result ?? null;
}
