import languagesImage from "../assets/study-tools-languages.webp";
import scienceImage from "../assets/study-tools-science.webp";
import planningImage from "../assets/study-tools-planning.webp";
import practiceImage from "../assets/study-tools-practice.webp";

// Register new tools here once. The catalog, related cards and galaxy use this list.
export const studyToolGroups = [
  {
    id: "languages",
    image: languagesImage,
    tools: [
      { slug: "language-lab", icon: "languages", title: "nav.language-lab", hint: "quick.languageHint" },
      { slug: "dictation", icon: "headphones", title: "quick.dictation", hint: "studyTools.dictationHint" },
      { slug: "english-dialogues", icon: "dialogues", title: "quick.dialogues", hint: "studyTools.dialoguesHint" },
    ],
  },
  {
    id: "science",
    image: scienceImage,
    tools: [
      { slug: "subjects", icon: "study", title: "nav.subjects", hint: "subjects.hint" },
      { slug: "laboratory", icon: "study", title: "quick.lab", hint: "studyTools.labHint" },
      { slug: "dev-lab", icon: "javascript", title: "nav.devLab", hint: "devLab.hint" },
      { slug: "sql-lab", icon: "database", title: "studyTools.sql", hint: "studyTools.sqlHint" },
      { slug: "workshop", icon: "workshop", title: "quick.workshop", hint: "quick.workshopHint" },
      { slug: "formulas", icon: "formulas", title: "quick.formulas", hint: "quick.formulasHint" },
      { slug: "units", icon: "units", title: "quick.units", hint: "studyTools.unitsHint" },
      { slug: "formula-trainer", icon: "formulaTrainer", title: "quick.trainer", hint: "studyTools.trainerHint" },
    ],
  },
  {
    id: "planning",
    image: planningImage,
    tools: [
      { slug: "focus", icon: "headphones", title: "focus.title", hint: "focus.hint" },
      { slug: "homework", icon: "homework", title: "quick.homework", hint: "quick.homeworkHint" },
      { slug: "study-journal", icon: "journal", title: "nav.study-journal", hint: "journal.intro" },
      { slug: "academy", icon: "calendarPlan", title: "nav.academy", hint: "academy.hint" },
      { slug: "exam-plan", icon: "calendarPlan", title: "studyTools.examPlan", hint: "studyTools.examPlanHint" },
      { slug: "study-plan", icon: "daily", title: "studyTools.plan", hint: "studyTools.planHint" },
      { slug: "my-search", icon: "search", title: "studyTools.search", hint: "studyTools.searchHint" },

      { slug: "review-sheet", icon: "print", title: "studyTools.sheet", hint: "studyTools.sheetHint" },
    ],
  },
  {
    id: "practice",
    image: practiceImage,
    tools: [
      { slug: "materials", icon: "study", title: "nav.materials", hint: "materials.hint" },
      { slug: "oral-exam", icon: "microphone", title: "studyTools.oral", hint: "studyTools.oralHint" },
      { slug: "pdf-quiz", icon: "pdfFile", title: "studyTools.pdf", hint: "studyTools.pdfHint" },
      { slug: "notes-quiz", icon: "quiz", title: "quick.notesQuiz", hint: "studyTools.notesHint" },
      { slug: "learning-paths", icon: "learningPath", title: "quick.paths", hint: "studyTools.pathsHint" },
      { slug: "skill-map", icon: "skillMap", title: "quick.skillMap", hint: "quick.skillMapHint" },
      { slug: "adaptive-practice", icon: "adaptive", title: "quick.adaptive", hint: "quick.adaptiveHint" },
      { slug: "diagnostic", icon: "diagnostic", title: "studyTools.diagnostic", hint: "studyTools.diagnosticHint" },
      { slug: "peer-review", icon: "peerReview", title: "studyTools.peer", hint: "studyTools.peerHint" },
      { slug: "live-quiz", icon: "liveQuiz", title: "quick.live", hint: "studyTools.liveHint" },
    ],
  },
];

export function findStudyTool(slug) {
  return studyToolGroups.flatMap((group) => group.tools).find((tool) => tool.slug === slug);
}
