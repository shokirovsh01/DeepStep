import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import MobileLayout from "./components/MobileLayout";
import { useMobileLayout } from "./context/useMobileLayout";
import About from "./pages/About";
import Achievements from "./pages/Achievements";
import Challenges from "./pages/Challenges";
import Feed from "./pages/Feed";
import Leaderboard from "./pages/Leaderboard";
import Login from "./pages/Login";
import News from "./pages/News";
import MyWork from "./pages/MyWork";
import StudyMistakes from "./pages/StudyMistakes";
import StudyProgress from "./pages/StudyProgress";
import StudyTraining from "./pages/StudyTraining";
import Notes from "./pages/Notes";
import Notifications from "./pages/Notifications";
import Profile from "./pages/Profile";
import PublicProfile from "./pages/PublicProfile";

const Home = lazy(() => import("./pages/Home"));
const Sandbox = lazy(() => import("./pages/Sandbox"));
const AssistantChat = lazy(() => import("./pages/AssistantChat"));
const ChallengeDetail = lazy(() => import("./pages/ChallengeDetail"));
const TitleCases = lazy(() => import("./pages/TitleCases"));
const LearningTools = lazy(() => import("./pages/LearningTools"));
const DailyQuiz = lazy(() => import("./pages/DailyQuiz"));
const RecallCards = lazy(() => import("./pages/RecallCards"));
const StudyGroups = lazy(() => import("./pages/StudyGroups"));
const PracticeMenu = lazy(() => import("./pages/PracticeMenu"));
const PracticeSession = lazy(() => import("./pages/PracticeSession"));
const QuestionReports = lazy(() => import("./pages/QuestionReports"));
const MobileHome = lazy(() => import("./pages/MobileHome"));
const MobileMenu = lazy(() => import("./pages/MobileMenu"));
const Homework = lazy(() => import("./pages/Homework"));
const SkillMap = lazy(() => import("./pages/SkillMap"));
const LanguageLab = lazy(() => import("./pages/LanguageLab"));
const AdaptivePractice = lazy(() => import("./pages/AdaptivePractice"));
const GroupBoard = lazy(() => import("./pages/Classroom").then((module) => ({ default: module.GroupBoard })));
const GroupAssessments = lazy(() => import("./pages/Classroom").then((module) => ({ default: module.GroupAssessments })));
const Assessment = lazy(() => import("./pages/Classroom").then((module) => ({ default: module.AssessmentPage })));
const StudyWorkshop = lazy(() => import("./pages/StudyWorkshop"));
const StudyJournal = lazy(() => import("./pages/StudyJournal"));
const StudyTools = lazy(() => import("./pages/StudyTools"));
const LearningPaths = lazy(() => import("./pages/LearningPaths"));
const Laboratory = lazy(() => import("./pages/Laboratory"));
const PeerReview = lazy(() => import("./pages/PeerReview"));
const LiveQuiz = lazy(() => import("./pages/LiveQuiz"));
const GeneratedQuiz = lazy(() => import("./pages/GeneratedQuiz"));
const Games = lazy(() => import("./pages/Games"));
const Statistics = lazy(() => import("./pages/Statistics"));
const AdminStatistics = lazy(() => import("./pages/Statistics").then((pages) => ({ default: pages.AdminStatistics })));

export default function App() {
  const mobile = useMobileLayout();
  const mobileHome = <Suspense fallback={null}><MobileHome /></Suspense>;
  return (
    <Routes>
      <Route element={mobile ? <MobileLayout /> : <Layout />}>
        <Route path="/" element={mobile ? mobileHome : <Suspense fallback={null}><Home /></Suspense>} />
        <Route path="/challenges" element={<Challenges />} />
        <Route path="/learning-goal" element={<Suspense fallback={null}><LearningTools key="goal" /></Suspense>} />
        <Route path="/bookmarks" element={<Suspense fallback={null}><LearningTools key="bookmarks" bookmarks /></Suspense>} />
        <Route path="/daily" element={<Suspense fallback={null}><DailyQuiz /></Suspense>} />
        <Route path="/review-cards" element={<Suspense fallback={null}><RecallCards /></Suspense>} />
        <Route path="/groups/:groupId/board" element={<Suspense fallback={null}><GroupBoard /></Suspense>} />
        <Route path="/groups/:groupId/assessments" element={<Suspense fallback={null}><GroupAssessments /></Suspense>} />
        <Route path="/assessment/:id" element={<Suspense fallback={null}><Assessment /></Suspense>} />
        {["language-lab", "language-check", "typing", "vocabulary", "dictation", "english-dialogues"].map((section) => <Route key={section} path={"/" + section}
          element={<Suspense fallback={null}><LanguageLab key={section} section={section} /></Suspense>} />)}
        <Route path="/adaptive-practice" element={<Suspense fallback={null}><AdaptivePractice /></Suspense>} />
        <Route path="/groups/:groupId?" element={<Suspense fallback={null}><StudyGroups /></Suspense>} />
        {["study-tools", "study-plan", "my-search", "notes-quiz", "review-sheet"].map((page) => (
          <Route key={page} path={"/" + page} element={<Suspense fallback={null}><StudyTools key={page} page={page} /></Suspense>} />
        ))}
        {["workshop", "formulas", "units", "formula-trainer"].map((section) => <Route key={section} path={"/" + section}
          element={<Suspense fallback={null}><StudyWorkshop key={section} section={section} /></Suspense>} />)}
        <Route path="/homework" element={<Suspense fallback={null}><Homework /></Suspense>} />
        <Route path="/skill-map" element={<Suspense fallback={null}><SkillMap /></Suspense>} />
        <Route path="/study-journal" element={<Suspense fallback={null}><StudyJournal /></Suspense>} />
        <Route path="/learning-paths" element={<Suspense fallback={null}><LearningPaths key="paths" /></Suspense>} />
        <Route path="/diagnostic" element={<Suspense fallback={null}><LearningPaths key="diagnostic" diagnostic /></Suspense>} />
        <Route path="/laboratory" element={<Suspense fallback={null}><Laboratory /></Suspense>} />
        <Route path="/peer-review" element={<Suspense fallback={null}><PeerReview /></Suspense>} />
        <Route path="/live-quiz/:code?" element={<Suspense fallback={null}><LiveQuiz /></Suspense>} />
        <Route path="/mobile" element={mobileHome} />
        <Route path="/mobile/menu" element={<Suspense fallback={null}><MobileMenu /></Suspense>} />
        <Route path="/exam" element={<Suspense fallback={null}><PracticeMenu key="exam" /></Suspense>} />
        <Route path="/shared-quizzes" element={<Suspense fallback={null}><PracticeMenu key="shared" shared /></Suspense>} />
        <Route path="/practice/:practiceId" element={<Suspense fallback={null}><PracticeSession /></Suspense>} />
        <Route path="/question-reports" element={<Suspense fallback={null}><QuestionReports /></Suspense>} />
        <Route path="/ai-quiz" element={<Suspense fallback={null}><GeneratedQuiz /></Suspense>} />
        <Route path="/challenges/:slug" element={<Suspense fallback={null}><ChallengeDetail /></Suspense>} />
        <Route path="/my-work/:workId?" element={<MyWork />} />
        <Route path="/my-work/mistakes" element={<StudyMistakes />} />
        <Route path="/my-work/progress" element={<StudyProgress />} />
        <Route path="/my-work/training/:trainingId?" element={<StudyTraining />} />
        <Route path="/sandbox" element={<Suspense fallback={null}><Sandbox /></Suspense>} />
        <Route path="/games/:gameId/:matchId" element={<Suspense fallback={null}><Games /></Suspense>} />
        <Route path="/games/:gameId?" element={<Suspense fallback={null}><Games /></Suspense>} />
        <Route path="/feed" element={<Feed />} />
        <Route path="/leaderboard" element={<Leaderboard />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/statistics" element={<Suspense fallback={null}><Statistics /></Suspense>} />
        <Route path="/admin-statistics" element={<Suspense fallback={null}><AdminStatistics /></Suspense>} />
        <Route path="/profiles/:username" element={<PublicProfile />} />
        <Route path="/title-cases" element={<Suspense fallback={null}><TitleCases key="titles" /></Suspense>} />
        <Route path="/badge-cases" element={<Suspense fallback={null}><TitleCases key="icons" icons /></Suspense>} />
        <Route path="/achievements" element={<Achievements />} />
        <Route path="/assistant/:threadId?" element={<Suspense fallback={null}><AssistantChat /></Suspense>} />
        <Route path="/login" element={<Login />} />
        <Route path="/notes" element={<Notes />} />
        <Route path="/news" element={<News />} />
        <Route path="/about" element={<About />} />
        <Route path="/notifications" element={<Notifications />} />
      </Route>
    </Routes>
  );
}
