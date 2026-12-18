const copy = {
  ru: {
    journeyTitle: "Маршрут по галактикам", journeyStart: "Начать путешествие", journeyTools: "Все функции системы",
    title: "Галактика DeepStep", intro: "Выбери звёздную систему и открой раздел DeepStep.",
    mapWord: "Галактика", back: "Карта галактики", dashboard: "Учебный обзор", enter: "Войти в систему", overview: "Открыть каталог", pick: "Выбери инструмент, чтобы перейти к нему.", admin: "Админ-панель",
    open: "Открыть карту", home: "На главную", close: "Закрыть карту", replay: "Повторить полёт",
    skip: "Пропустить", flight: "Полёт к галактике", travel: "Курс на DeepStep",
    map: "Звёздные системы", featured: "Открыть раздел", study: "Учёба", work: "Мои работы",
    community: "Сообщество", support: "Поддержка",
    studyHint: "Проверь себя в тестах, решай задачи и повторяй материал.",
    languagesHint: "Тренируй грамматику и скорость печати, проверяй тексты.",
    workHint: "Открывай свои решения, разборы и историю прогресса.",
    assistantHint: "Задай вопрос или попроси объяснить сложную тему.",
    gamesHint: "Играй в шахматы с другом и тренируйся в мини-играх.",
    communityHint: "Заходи в учебные группы, общайся в чатах и пиши администрации.",
  },
  en: {
    journeyTitle: "Journey through the galaxies", journeyStart: "Start the journey", journeyTools: "Explore the whole system",
    title: "The DeepStep galaxy", intro: "Choose a star system to explore a section of DeepStep.",
    mapWord: "Galaxy", back: "Galaxy map", dashboard: "Learning dashboard", enter: "Enter system", overview: "Open catalog", pick: "Choose a tool to open it.", admin: "Admin panel",
    open: "Open the map", home: "Back to home", close: "Close the map", replay: "Replay flight",
    skip: "Skip", flight: "Flight to the galaxy", travel: "Setting course for DeepStep",
    map: "Star systems", featured: "Open section", study: "Study", work: "My work",
    community: "Community", support: "Support",
    studyHint: "Test your knowledge, solve problems and review what you learned.",
    languagesHint: "Practise grammar and typing, and check your writing.",
    workHint: "Find your submissions, reviews and progress history.",
    assistantHint: "Ask a question or get an explanation of a tricky topic.",
    gamesHint: "Play chess with a friend and try the mini-games.",
    communityHint: "Join study groups, chat with classmates and contact support.",
  },
  tg: {
    journeyTitle: "Саёҳат миёни галактикаҳо", journeyStart: "Оғози саёҳат", journeyTools: "Ҳамаи абзорҳои низом",
    title: "Галактикаи DeepStep", intro: "Низоми ситораҳоро интихоб кун, то ба бахши DeepStep гузарӣ.",
    mapWord: "Галактика", back: "Харитаи галактика", dashboard: "Шарҳи омӯзиш", enter: "Вуруд ба низом", overview: "Кушодани феҳрист", pick: "Абзореро интихоб кун, то онро кушоӣ.", admin: "Панели маъмур",
    open: "Кушодани харита", home: "Ба саҳифаи асосӣ", close: "Пӯшидани харита", replay: "Такрори парвоз",
    skip: "Гузаштан", flight: "Парвоз ба галактика", travel: "Бо самти DeepStep",
    map: "Низомҳои ситораҳо", featured: "Кушодани бахш", study: "Омӯзиш", work: "Корҳои ман",
    community: "Ҷомеа", support: "Дастгирӣ",
    studyHint: "Донишатро санҷ, масъалаҳо ҳал кун ва маводро такрор намо.",
    languagesHint: "Грамматика ва суръати чопро машқ кун ва матнро бисанҷ.",
    workHint: "Корҳо, таҳлилҳо ва таърихи пешрафтатро бубин.",
    assistantHint: "Савол деҳ ё шарҳи мавзӯи душворро дархост кун.",
    gamesHint: "Бо дӯстат шоҳмот бозӣ кун ва бозиҳои хурдро санҷ.",
    communityHint: "Ба гурӯҳҳои омӯзишӣ ҳамроҳ шав ва бо маъмурият тамос гир.",
  },
};

export function galaxyCopy(language) {
  return copy[language] || copy.ru;
}

export const systems = [
  { id: "study", icon: "literature", title: "study", color: "#ffd491", deep: "#ad5c2f", variant: "ring",
    desktop: [22, 35], mobile: [22, 30], size: 82,
    links: [["/challenges", "nav.challenges"], ["/daily", "daily.title"], ["/study-tools", "nav.study-tools"]] },
  { id: "languages", icon: "languages", title: "nav.language-lab", color: "#9cebdc", deep: "#278781",
    desktop: [46, 18], mobile: [51, 15], size: 55,
    links: [["/language-lab", "nav.language-lab"], ["/language-check", "quick.grammarCheck"], ["/typing", "quick.typing"]] },
  { id: "assistant", icon: "aiQuiz", title: "nav.assistant", color: "#e6c9ff", deep: "#714bde", variant: "energy",
    desktop: [77, 29], mobile: [77, 35], size: 75,
    links: [["/assistant", "nav.assistant"], ["/ai-quiz", "generate.title"]] },
  { id: "work", icon: "homework", title: "work", color: "#9fcbff", deep: "#3d64be",
    desktop: [32, 68], mobile: [24, 65], size: 65,
    links: [["/my-work", "work"], ["/study-journal", "nav.study-journal"], ["/statistics", "nav.statistics"]] },
  { id: "games", icon: "games", title: "nav.games", color: "#ffb7bb", deep: "#a4387d", variant: "ring",
    desktop: [61, 78], mobile: [55, 79], size: 80,
    links: [["/games", "nav.games"]] },
  { id: "community", icon: "peerReview", title: "community", color: "#c9bcff", deep: "#5654b7",
    desktop: [85, 62], mobile: [80, 60], size: 57,
    links: [["/groups", "nav.groups"], ["/support", "support"]] },
];

const key = "deepstep.galaxy.visited.v1";
let visitedHere = false;

export function hasSeenGalaxy() {
  try {
    return visitedHere || localStorage.getItem(key) === "1";
  } catch {
    return visitedHere;
  }
}

export function markGalaxySeen() {
  visitedHere = true;
  try {
    localStorage.setItem(key, "1");
  } catch {
    // The in-memory flag also covers blocked browser storage.
  }
}
