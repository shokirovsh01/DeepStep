const paths = {
  database: "M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0v12a8 3 0 0 0 16 0V6M4 12a8 3 0 0 0 16 0",
  microphone: "M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0V6ZM5 10v1a7 7 0 0 0 14 0v-1m-7 8v3m-3 0h6",
  pdfFile: "M13 3H5v18h14V9l-6-6v6h6m-11 4h8m-8 4h5",
  calendarPlan: "M4 5h16v16H4zM8 3v4m8-4v4M4 10h16m-11 5 2 2 4-4",

  bell: "M18 8a6 6 0 1 0-12 0c0 5-3 6-3 9h18c0-3-3-4-3-9Zm-8 12a2 2 0 0 0 4 0",
  headphones: "M4 15v-3a8 8 0 0 1 16 0v3M4 14h2a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2H5a1 1 0 0 1-1-1v-5Zm16 0h-2a2 2 0 0 0-2 2v2a2 2 0 0 0 2 2h1a1 1 0 0 0 1-1v-5Z",
  dialogues: "M4 4h13v9H9l-4 3v-3H4Zm7 12v3h5l4 2v-2h1v-9h-2M7 8h6",
  units: "m3 15 12-12 6 6L9 21l-6-6Zm9-9 3 3m-6 0 2 2m-5 1 3 3",
  formulaTrainer: "M8 3h8v4H8zM8 5H5v16h14V5h-3m-7 6h6m-6 4h2m2 0h2m-6 3h2m2 0h2",
  print: "M7 8V3h10v5M7 16H4V8h16v8h-3M7 13h10v8H7zm10-2h.01",
  learningPath: "M6 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM8 7h7a3 3 0 0 1 0 6H9a2 2 0 0 0 0 4h7",
  diagnostic: "M5 18a8 8 0 1 1 14 0H5Zm7-3 4-4m-4 4h.01M7 13h.01m5-5h.01",
  peerReview: "M5 4h12v10H9l-4 3v-3H3V4h2Zm2 5 2 2 4-4m-1 10h3l4 3v-3h2V8h-2",
  liveQuiz: "M5 8a10 10 0 0 0 0 8m3-6a5 5 0 0 0 0 4m11-6a10 10 0 0 1 0 8m-3-6a5 5 0 0 1 0 4m-2-2a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z",
  daily: "M5 6h14v14H5zM5 10h14M8 3v4m8-4v4m-7 8 2 2 4-4",
  quiz: "M6 3h12v18H6zM9 8l1 1 2-2m1 1h2m-6 6 1 1 2-2m1 1h2",
  study: "M9 3h6m-5 0v7l-5 8a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-8V3m-7 12h10m-6 2h.01m3 2h.01",
  written: "M11 4H5v16h14v-6m-9 1 1-4 7-7 3 3-7 7-4 1Z",
  homework: "M4 7V5h6l2 2h8v13H4zM8 14l2 2 5-5",
  skillMap: "M5 5h3v3H5zM16 3h3v3h-3zM16 18h3v3h-3zM8 6h4v14h4m-4-7h6V6",
  languages: "M3 5h11M5 3v2m-2 8c5-1 7-4 8-8M5 8c1 2 3 4 6 5m1 7 4-10 4 10m-7-3h6",
  adaptive: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0 5h.01",
  workshop: "M4 20V6h16v14zM4 10h16m-12 4h3m-1.5-1.5v3M14 15h3m-3 2h3",
  formulas: "M18 4H6l7 8-7 8h12m0-16v3m0 10v3",
  cards: "M7 3h13v14m-3-11v15H4V6zm-9 5h5m-5 4h5",
  journal: "M5 4h14v16H5zM8 2v5m8-5v5M8 11h8m-8 4h6",
  mobile: "M7 3h10v18H7zM7 6h10m-10 11h10m-5 2h.01",
  studyTools: "M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z",
  exam: "M9 5H5v16h14V5h-4M9 3h6v4H9zm-1 9h8m-8 4h6",
  aiQuiz: "M12 3l2.3 6.7L21 12l-6.7 2.3L12 21l-2.3-6.7L3 12l6.7-2.3L12 3Zm7 0v4m-2-2h4",
  assistant: "M4 5h16v12h-8l-4 4v-4H4zM8 10h.01m4 0h.01m4 0h.01",
  games: "M7 6h10a4 4 0 0 1 4 4l1 6a2 2 0 0 1-3 2l-3-3H8l-3 3a2 2 0 0 1-3-2l1-6a4 4 0 0 1 4-4Zm0 4v4m-2-2h4m7-2h.01m2 3h.01",
  shared: "M12 5v10m-3-3 3 3 3-3M7 8H4v12h16V8h-3M9 5l3-3 3 3",
  progress: "M4 20h16M7 16v-4m5 4V8m5 8V4",
  leaderboard: "M7 4h10v6a5 5 0 0 1-10 0V4Zm0 2H3v2a4 4 0 0 0 4 4m10-6h4v2a4 4 0 0 1-4 4m-5 3v5m-4 0h8",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  search: "M20 20l-4-4m2-5a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z",
  algebra: "M4 9h6m-3-3v6m7-3h6m-6 6h6M4 17l5 4m0-4-5 4",
  physics: "M21 12c0 2.5-4 4.5-9 4.5S3 14.5 3 12s4-4.5 9-4.5 9 2 9 4.5Zm-4.5 7.8c-2.2 1.2-5.9-1.1-8.4-5.4C5.7 10.1 5.5 5.8 7.5 4.2c2.2-1.2 5.9 1.1 8.4 5.4 2.4 4.3 2.6 8.6.6 10.2ZM12 12h.01",
  english: "M3 19 8 6l5 13M5 15h6m4-1a3 3 0 1 1 6 0v5m0-4h-3a2 2 0 1 0 0 4h3",
  geography: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM3 12h18M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18Z",
  history: "M3 9h18L12 3 3 9Zm2 12h14M6 18v-6m6 6v-6m6 6v-6",
  python: "M11 3h4a3 3 0 0 1 3 3v4a3 3 0 0 1-3 3H9v4H6a3 3 0 0 1-3-3v-3a3 3 0 0 1 3-3h5V3Zm2 18H9a3 3 0 0 1-3-3m12-11h1a2 2 0 0 1 2 2v4a3 3 0 0 1-3 3h-5v5m1-15h.01m-4 12h.01",
  javascript: "M8 6l-5 6 5 6m8-12 5 6-5 6m-2-14-4 16",
  web: "M4 5h16v14H4zM4 9h16m-13-2h.01m3 0h.01m-3 6 3 2-3 2m6 0h4",
  geometry: "M4 20V4l16 16H4Zm5-5h5m-5 0v5",
  biology: "M8 4c0 8 8 8 8 16m0-16c0 8-8 8-8 16M8 6h8m-6 4h4m-4 4h4m-6 4h8",
  russian: "M4 18 9 6l5 12M6 14h6m5-8v12m4-6h-4",
  literature: "M12 7c-2-2-5-3-9-2v13c4-1 7 0 9 2 2-2 5-3 9-2V5c-4-1-7 0-9 2Zm0 0v13",
  astronomy: "M18 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0ZM4 16c-2-1 .5-4 5-6s9-3 11-2 0 4-5 6-9 3-11 2ZM19 3v4m-2-2h4",
  ecology: "M20 4c-8 0-14 2-14 9a5 5 0 0 0 5 5c7 0 9-6 9-14ZM4 21l10-10",
  music: "M9 6v11a3 2 0 1 1-3-2h3m0-9 10-3v11a3 2 0 1 1-3-2h3M9 9l10-3",
  art: "M12 4c-5 0-9 3-9 8s4 8 8 8c2 0 3-1 2-3-1-1 0-2 2-2h2c3 0 4-2 4-4 0-4-4-7-9-7Zm-4 6h.01m3-2h.01m4 0h.01m3 3h.01",
  tajik: "M4 6h14v11h-5l-4 3v-3H4zM8 10h6m-3 0v4m7-5h2v9",
  football: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-4 4 3-2 5h-4l-2-5 4-3Zm0-5v5m4 3 5-1m-7 6 3 3m-7-3-3 3m1-8-5-1",
  basketball: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM6 6l12 12M6 18 18 6M3 10c5 0 10 5 10 11M11 3c0 6 4 10 10 11",
  chess: "M5 20h14v-3h-2v-3c0-4-2-7-5-8V3L8 6 5 11l3 2 3-2c0 3-2 5-4 6H5v3Z",
  athletics: "M17 5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0ZM6 9l4-2 4 2 3 4h3m-6-4-3 5 4 3v4m-4-7-3 5H4",
  swimming: "M18 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM5 15l4-4 4 4M2 17q2 2 5 0t5 0t5 0t5 0M2 21q2 2 5 0t5 0t5 0t5 0M9 11l3-4h5",
  volleyball: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 0c-1-4 0-7 1-9m-1 9c4 0 6 2 8 4m-8-4c-2 4-4 5-7 6M9 3c-2 3-2 6-1 9m12 1c-2-2-4-4-7-4m-1 12c2-1 4-3 5-5",
  "linear-algebra": "M7 4H4v16h3m10-16h3v16h-3M9 8h.01m6 0h.01m-6 4h.01m6 0h.01m-6 4h.01m6 0h.01",
  calculus: "M16 4c-5-2-4 5-5 9s-1 8-5 7m3-10h8m-2 7 3-3m-3 0 3 3",
  statistics: "M4 20h16M7 16v-3m5 3V9m5 7V5",
  probability: "M5 5h14v14H5zM8 8h.01m8 0h.01m-4 4h.01m-4 4h.01m8 0h.01",
  economics: "M4 20V4m0 16h16M7 15l4-4 3 2 5-6m-4 0h4v4",
  logic: "M5 7h5m-5 10h5m0-13h3a8 8 0 0 1 0 16h-3V4Zm11 8h2",
  "research-methods": "M5 4h9v4m-9-4v16h8m-5-12h3m-3 4h2m10 7-3-3m1-3a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  "discrete-math": "M5 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm14 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM12 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM7 6h10M6 8l5 8m7-8-5 8",
  school: "M4 20h16M6 20V9l6-5 6 5v11m-8 0v-5h4v5m-2-9h.01",
  university: "m2 9 10-5 10 5-10 5-10-5Zm4 2v5c2 3 10 3 12 0v-5m4-2v7",
  sport: "M12 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm-4 13-2 5 6-2 6 2-2-5m-4-9v4m-2-2h4",
};

const colors = {
  amber: ["calendarPlan", "daily", "written", "homework", "exam", "algebra", "history", "javascript", "art", "basketball", "economics", "leaderboard", "units", "print"],
  mint: ["database", "study", "adaptive", "cards", "progress", "biology", "geography", "ecology", "swimming", "athletics", "research-methods", "formulaTrainer", "diagnostic"],
  rose: ["languages", "journal", "games", "russian", "literature", "tajik", "music", "football", "volleyball", "probability", "headphones", "dialogues"],
  violet: ["microphone", "aiQuiz", "skillMap", "assistant", "physics", "astronomy", "chess", "calculus", "logic", "discrete-math", "university", "learningPath", "peerReview", "liveQuiz"],
};

const aliases = { chemistry: "study", programming: "javascript", all: "studyTools", other: "literature" };
const tones = Object.fromEntries(Object.entries(colors).flatMap(([tone, names]) => names.map((name) => [name, tone])));

export default function LearningIcon({ name, bare = false }) {
  const id = aliases[name] || name;
  const graphic = (
    <svg aria-hidden="true" focusable="false" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[id] || paths.literature} />
    </svg>
  );
  return bare ? graphic : <span className="learning-icon" data-tone={tones[id] || "blue"} aria-hidden="true">{graphic}</span>;
}
