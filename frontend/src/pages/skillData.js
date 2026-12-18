export const map = {
  algebra: [
    ["fractions", "fraction", []], ["linear", "linear", ["fractions"]],
    ["systems", null, ["linear"]], ["function", null, ["linear"]],
  ],
  physics: [["speed", "motion", []], ["newton", null, ["speed"]], ["ohm", "circuit", []]],
  chemistry: [["atoms", null, []], ["molar", "amount", ["atoms"]], ["percent", "mass-fraction", []]],
};

export function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}


