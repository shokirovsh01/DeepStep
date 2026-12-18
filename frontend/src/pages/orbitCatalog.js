import { studyToolGroups } from "../components/studyToolCatalog";
import { systems } from "./galaxyData";

const destinations = {
  study: [
    ["/challenges", "nav.challenges", "quiz"], ["/daily", "daily.title", "daily"],
    ["/challenges?mode=study", "study.mode", "study"], ["/challenges?mode=written", "quiz.written", "written"],
    ["/exam", "mobile.exam", "exam"], ["/galaxy/study/tools", "nav.study-tools", "studyTools"],
    ["/review-cards", "nav.review-cards", "cards"], ["/learning-goal", "nav.learning-goal", "adaptive"],
    ["/mobile/study", "mobile.study", "literature"], ["/shared-quizzes", "mobile.sharedQuizzes", "shared"],
  ],
  languages: [
    ["/language-lab", "nav.language-lab", "languages"], ["/language-check", "quick.grammarCheck", "written"],
    ["/typing", "quick.typing", "javascript"], ["/vocabulary", "quick.vocabulary", "literature"],
    ["/dictation", "quick.dictation", "headphones"], ["/english-dialogues", "quick.dialogues", "dialogues"],
  ],
  work: [
    ["/my-work", "nav.my-work", "homework"], ["/my-work/mistakes", "mobile.mistakes", "diagnostic"],
    ["/my-work/progress", "mobile.subjectProgress", "skillMap"], ["/study-journal", "nav.study-journal", "journal"],
    ["/statistics", "nav.statistics", "progress"], ["/profile", "nav.profile", "mobile"],
    ["/notes", "nav.notes", "written"], ["/bookmarks", "nav.bookmarks", "cards"],
    ["/achievements", "nav.achievements", "sport"], ["/title-cases", "nav.title-cases", "shared"],
    ["/badge-cases", "mobile.badges", "leaderboard"], ["/notifications", "nav.notifications", "liveQuiz"],
  ],
  assistant: [
    ["/assistant", "nav.assistant", "assistant"], ["/ai-quiz", "generate.title", "aiQuiz"], ["/sandbox", "nav.sandbox", "javascript"],
  ],
  community: [
    ["/school","nav.school","school"],
    ["/league", "nav.league", "leaderboard"],
    ["/clans", "nav.clans", "leaderboard"],
    ["/world", "nav.world", "study"], ["/plans", "nav.plans", "study"], ["/universe", "nav.universe", "study"], ["/personal", "nav.personal", "study"], ["/social", "nav.social", "dialogues"], ["/channels", "nav.channels", "dialogues"], ["/friends", "nav.friends", "dialogues"],
    ["/groups", "nav.groups", "peerReview"], ["/feed", "nav.feed", "assistant"],
    ["/leaderboard", "nav.leaderboard", "leaderboard"], ["/support", "nav.support", "dialogues"],
    ["/news", "nav.news", "journal"], ["/about", "nav.about", "astronomy"],
    ["/live-quiz", "quick.live", "liveQuiz"], ["/peer-review", "studyTools.peer", "peerReview"],
  ],
};

export const gameDestinations = [
  ["arena","liveQuiz"], ["duel", "shared"], ["chess", "chess"], ["network", "skillMap"], ["pulse", "aiQuiz"],
  ["cup", "leaderboard"], ["tactics", "chess"], ["four", "chess"], ["draughts", "games"], ["sudoku", "logic"], ["sea", "geography"], ["crossword", "languages"],
  ["echo", "cards"], ["orbit", "astronomy"], ["balance", "algebra"], ["mirror", "art"],
  ["code", "javascript"], ["links", "languages"],
];

destinations.games = gameDestinations.map(([id, icon]) => ["/games/" + id, "games." + id, icon, null, "games." + id + "Summary"]);

export const toolsPath = "/galaxy/study/tools";
const toolGroups = studyToolGroups.map(({ id, image, tools }, index) => ({
  id,
  title: "studyTools.group." + id,
  image,
  color: ["#9cebdc", "#a7c9ff", "#ffd491", "#e6c9ff"][index],
  area: tools.map(({ slug, title, icon, hint }) => ["/" + slug, title, icon, null, hint]),
}));

const homes = {
  assistant: ["materials","pdf-quiz","oral-exam","dev-lab","sql-lab","notes-quiz"],
  work: ["homework","study-plan","my-search","review-sheet","exam-plan","skill-map","focus"],
  community: ["peer-review","live-quiz"],
  languages: ["language-lab","english-dialogues","dictation"],
};
for(const group of toolGroups){
  for(const item of group.area){
    if(Object.values(destinations).some(area=>area.some(([url])=>url===item[0])))continue;
    const home=Object.keys(homes).find(id=>homes[id].includes(item[0].slice(1))) || "study";
    destinations[home].push(item);
  }
}
destinations.study.push(["/dashboard","dashboard","school"],["/study-tools","orbit.catalog","studyTools"]);
destinations.community.push(["/expeditions","nav.expeditions","astronomy"]);
destinations.work.push(["/company","nav.company","learningPath"],["/orbit#crew","orbit.crew","astronomy"],["/career","nav.career","learningPath"],["/orbit","orbit.personal","astronomy"],["/my-work/training","orbit.training","adaptive"]);
destinations.games.push(["/flight","orbit.flight","astronomy"],["/games","nav.games","games"]);

export const planetIndex=systems.flatMap(system=>destinations[system.id].map(item=>({system,item})));
const subjectIcons=["study","geometry","biology","school","history","geography","physics","music","history","astronomy","physics","study","study","learningPath","astronomy"];
subjectIcons.forEach((icon,i)=>planetIndex.push({system:systems.find(s=>s.id==="study"),item:["/subjects?tab="+i,"orbit.subject"+i,icon]}));

export function getOrbit(systemId, sector) {
  const system = systems.find(({ id }) => id === systemId);
  if (!system) return null;
  if (!sector) return { system, title: system.title, area: destinations[systemId], color: system.color, back: "/galaxy" };
  if (systemId !== "study") return null;
  if (sector === "tools") return {
    system, title: "nav.study-tools", color: system.color, back: "/galaxy/study",
    original: "/study-tools",
    area: toolGroups.map(({ id, image, title, color }) => [toolsPath + "/" + id, title, "studyTools", image, null, color]),
  };
  const group = sector.startsWith("tools/") && toolGroups.find(({ id }) => id === sector.slice(6));
  return group ? { ...group, system, back: toolsPath, original: "/study-tools#tools-" + group.id } : null;
}

export function findOrbitForPath(pathname) {
  const root = "/" + pathname.split("/")[1];
  if (root === "/study-tools") return { path: toolsPath, title: "nav.study-tools" };
  if (root === "/games") return { path: "/galaxy/games", title: "nav.games" };
  if (["/admin-statistics", "/question-reports"].includes(root)) return null;
  if (["/practice", "/assessment"].includes(root)) return { path: "/galaxy/study", title: "study" };
  if (root === "/profiles") return { path: "/galaxy/community", title: "community" };
  for (const { id, title } of systems) {
    if (destinations[id].some(([path]) => path === root || path.split("?")[0] === root)) return { path: "/galaxy/" + id, title };
  }
  const child = toolGroups.find(({ area }) => area.some(([path]) => path === root));
  return child ? { path: toolsPath + "/" + child.id, title: child.title } : null;
}



