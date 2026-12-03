import assert from "node:assert/strict";
import { test } from "node:test";
import { conversions, convertUnit, formulaBank } from "./formulaBank.js";
import { correctAnswer, levels, makeWorksheet, numberInput, subjects } from "./workshopMath.js";

test("every subject and level produces five unique and solvable tasks", () => {
  for (const subject of Object.keys(subjects)) {
    for (const [level] of levels) {
      for (let seed = 0; seed < 997; seed++) {
        const list = makeWorksheet(subject, level, seed);
        assert.equal(list.length, 5);
        assert.equal(new Set(list.map((item) => item.prompt)).size, 5);
        assert(list.every((item) => Number.isFinite(item.answer) && item.hints.length && item.ways.length));
      }
    }
  }
});

test("answers accept decimal commas, negative signs and equivalent fractions", () => {
  assert.equal(numberInput("−1,25"), -1.25);
  assert.equal(numberInput(" 3 / 4 "), 0.75);
  assert.equal(numberInput("1/0"), null);
  assert.equal(numberInput("0x10"), null);
  assert.equal(numberInput("3 + 4"), null);
  assert(correctAnswer("2/6", 1 / 3));
  assert(!correctAnswer("0,33", 1 / 3));
  assert(!correctAnswer("0,00001", 0));
});

test("units and worked examples retain their intended physical values", () => {
  assert.equal(Object.keys(conversions).length, 7);
  assert.equal(convertUnit(72, "speed", "км/ч", "м/с"), 20);
  assert.equal(convertUnit(1, "area", "га", "м²"), 10000);
  assert(Math.abs(convertUnit(1, "volume", "л", "см³") - 1000) < 1e-9);
  assert.equal(convertUnit(0, "temperature", "°C", "K"), 273.15);
  assert.equal(convertUnit(32, "temperature", "°F", "°C"), 0);
  assert.equal(convertUnit(-274, "temperature", "°C", "K"), null);
  assert.equal(convertUnit(1, "length", "м", "кг"), null);
  const examples = { linear: 4, percent: 30, discriminant: 1, average: 5, newton: 3, ohm: 3, kinetic: 9,
    density: 2000, pressure: 5, mass: 36, fraction: 4, molarity: 0.2 };
  for (const formula of formulaBank) assert.equal(formula.calculate(formula.example), examples[formula.id]);
  assert.equal(formulaBank.find((item) => item.id === "fraction").calculate([200, 100]), null);
  assert.equal(formulaBank.find((item) => item.id === "ohm").calculate([12, 0]), null);
});
