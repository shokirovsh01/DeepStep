import Loading from "./components/Loading";
import {RecordVisit} from "./components/Recent";
import VisualEffects from "./pages/VisualEffects";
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
import Recovery from "./pages/Recovery";
import Login from "./pages/Login";
import News from "./pages/News";
import MyWork from "./pages/MyWork";
import StudyMistakes from "./pages/StudyMistakes";
import StudyProgress from "./pages/StudyProgress";
import StudyTraining from "./pages/StudyTraining";
import Notes from "./pages/Notes";
import Notifications from "./pages/Notifications";
import {SocialCallback} from "./components/SocialButtons";
import Profile from "./pages/Profile";
import Championship from "./pages/Championship";
import League from "./pages/League";
import Clans from "./pages/Clans";
import Channels from "./pages/Channels";
import Friends, {DirectChat} from "./pages/Friends";
import PublicProfile from "./pages/PublicProfile";

const Home = lazy(() => import("./pages/Home"));
const Pilot = lazy(() => import("./pages/Pilot"));
const Astronomy = lazy(() => import("./pages/Astronomy"));
const Farm = lazy(() => import("./pages/Farm"));
const Fishing = lazy(() => import("./pages/Fishing"));
const Pets = lazy(() => import("./pages/Pets"));
const Station = lazy(() => import("./pages/Station"));
const StarMap = lazy(() => import("./pages/StarMap"));
const Alliance = lazy(() => import("./pages/Alliance"));
const Orbit = lazy(() => import("./pages/Orbit"));
const Galaxy = lazy(() => import("./pages/Galaxy"));
const GalaxySystem = lazy(() => import("./pages/GalaxySystem"));
const Materials = lazy(() => import("./pages/Materials"));
const Subjects = lazy(() => import("./pages/Subjects"));
const World = lazy(() => import("./pages/World"));
const School = lazy(() => import("./pages/School"));
const Plans = lazy(() => import("./pages/Plans"));
const Universe = lazy(() => import("./pages/Universe"));
const Academy = lazy(() => import("./pages/Academy"));
const Expeditions = lazy(() => import("./pages/Expeditions"));
const Company = lazy(() => import("./pages/Company"));
const Career = lazy(() => import("./pages/Career"));
const Social = lazy(() => import("./pages/Social"));
import Personal,{Controls} from "./pages/Personal";
const ProLab = lazy(() => import("./pages/ProLab"));
const DevLab = lazy(() => import("./pages/DevLab"));
const Sandbox = lazy(() => import("./pages/Sandbox"));
const AssistantChat = lazy(() => import("./pages/AssistantChat"));
const ChallengeDetail = lazy(() => import("./pages/ChallengeDetail"));
const TitleCases = lazy(() => import("./pages/TitleCases"));
const LearningTools = lazy(() => import("./pages/LearningTools"));
const DailyQuiz = lazy(() => import("./pages/DailyQuiz"));
const RecallCards = lazy(() => import("./pages/RecallCards"));
const CommunityHub = lazy(() => import("./pages/CommunityHub"));
const StudyGroups = lazy(() => import("./pages/StudyGroups"));
const GroupChat = lazy(() => import("./pages/GroupChat"));
const Support = lazy(() => import("./pages/Support"));
const PracticeMenu = lazy(() => import("./pages/PracticeMenu"));
const PracticeSession = lazy(() => import("./pages/PracticeSession"));
const QuestionReports = lazy(() => import("./pages/QuestionReports"));
const MobileHome = lazy(() => import("./pages/MobileHome"));
const MobileMenu = lazy(() => import("./pages/MobileMenu"));
const MobileStudy = lazy(() => import("./pages/MobileStudy"));
const Homework = lazy(() => import("./pages/Homework"));
const OralExam = lazy(() => import("./pages/OralExam"));
const ExamPlan = lazy(() => import("./pages/ExamPlan"));
const SkillMap = lazy(() => import("./pages/SkillMap"));
const LanguageLab = lazy(() => import("./pages/LanguageLab"));
const AdaptivePractice = lazy(() => import("./pages/AdaptivePractice"));
const GroupBoard = lazy(() => import("./pages/Classroom").then((module) => ({ default: module.GroupBoard })));
const GroupAssessments = lazy(() => import("./pages/Classroom").then((module) => ({ default: module.GroupAssessments })));
const Assessment = lazy(() => import("./pages/Classroom").then((module) => ({ default: module.AssessmentPage })));
const StudyWorkshop = lazy(() => import("./pages/StudyWorkshop"));
const StudyJournal = lazy(() => import("./pages/StudyJournal"));
const Certificate = lazy(() => import("./pages/Certificate"));
const SqlLab = lazy(() => import("./pages/SqlLab"));
const PdfQuiz = lazy(() => import("./pages/PdfQuiz"));
const StudyTools = lazy(() => import("./pages/StudyTools"));
const LearningPaths = lazy(() => import("./pages/LearningPaths"));
const Focus = lazy(() => import("./pages/Focus"));
const Laboratory = lazy(() => import("./pages/Laboratory"));
const PeerReview = lazy(() => import("./pages/PeerReview"));
const LiveQuiz = lazy(() => import("./pages/LiveQuiz"));
const GeneratedQuiz = lazy(() => import("./pages/GeneratedQuiz"));
const Games = lazy(() => import("./pages/Games"));
const Statistics = lazy(() => import("./pages/Statistics"));
const AdminStatistics = lazy(() => import("./pages/Statistics").then((pages) => ({ default: pages.AdminStatistics })));

export default function App() {
  const mobile = useMobileLayout();
  const mobileHome = <Suspense fallback={<Loading/>}><MobileHome /></Suspense>;
  return (
    <><RecordVisit/><VisualEffects/><Controls/><Routes>
      <Route path="/" element={<Suspense fallback={<Loading/>}><Galaxy /></Suspense>} />
      <Route path="/certificate/:code" element={<Suspense fallback={<Loading/>}><Certificate /></Suspense>} />
      <Route path="/flight" element={<Suspense fallback={<Loading/>}><Pilot /></Suspense>} />
      <Route path="/galaxy" element={<Suspense fallback={<Loading/>}><Galaxy /></Suspense>} />
      <Route path="/mobile" element={<Suspense fallback={<Loading/>}><Galaxy /></Suspense>} />
      <Route path="/galaxy/:system/*" element={<Suspense fallback={<Loading/>}><GalaxySystem /></Suspense>} />
      <Route element={mobile ? <MobileLayout /> : <Layout />}>
        <Route path="/world" element={<Suspense fallback={<Loading/>}><World/></Suspense>}/>
        <Route path="/plans" element={<Suspense fallback={<Loading/>}><Plans /></Suspense>} />
        <Route path="/universe" element={<Suspense fallback={<Loading/>}><Universe /></Suspense>} />
        <Route path="/personal" element={<Personal/>}/>
        <Route path="/dashboard" element={mobile ? mobileHome : <Suspense fallback={<Loading/>}><Home /></Suspense>} />
        <Route path="/challenges" element={<Challenges />} />
        <Route path="/learning-goal" element={<Suspense fallback={<Loading/>}><LearningTools key="goal" /></Suspense>} />
        <Route path="/bookmarks" element={<Suspense fallback={<Loading/>}><LearningTools key="bookmarks" bookmarks /></Suspense>} />
        <Route path="/daily" element={<Suspense fallback={<Loading/>}><DailyQuiz /></Suspense>} />
        <Route path="/review-cards" element={<Suspense fallback={<Loading/>}><RecallCards /></Suspense>} />
        <Route path="/groups/:groupId/board" element={<Suspense fallback={<Loading/>}><GroupBoard /></Suspense>} />
        <Route path="/groups/:groupId/assessments" element={<Suspense fallback={<Loading/>}><GroupAssessments /></Suspense>} />
        <Route path="/assessment/:id" element={<Suspense fallback={<Loading/>}><Assessment /></Suspense>} />
        {["language-lab", "language-check", "typing", "vocabulary", "dictation", "english-dialogues"].map((section) => <Route key={section} path={"/" + section}
          element={<Suspense fallback={<Loading/>}><LanguageLab key={section} section={section} /></Suspense>} />)}
        <Route path="/adaptive-practice" element={<Suspense fallback={<Loading/>}><AdaptivePractice /></Suspense>} />
        <Route path="/groups/:groupId?" element={<Suspense fallback={<Loading/>}><StudyGroups /></Suspense>} />
        <Route path="/groups/:groupId/community" element={<Suspense fallback={<Loading/>}><CommunityHub /></Suspense>} />
        <Route path="/groups/:groupId/chat" element={<Suspense fallback={<Loading/>}><GroupChat /></Suspense>} />
        <Route path="/support/:threadId?" element={<Suspense fallback={<Loading/>}><Support /></Suspense>} />
        {["study-tools", "study-plan", "my-search", "notes-quiz", "review-sheet"].map((page) => (
          <Route key={page} path={"/" + page} element={<Suspense fallback={<Loading/>}><StudyTools key={page} page={page} /></Suspense>} />
        ))}
        {["workshop", "formulas", "units", "formula-trainer"].map((section) => <Route key={section} path={"/" + section}
          element={<Suspense fallback={<Loading/>}><StudyWorkshop key={section} section={section} /></Suspense>} />)}
        <Route path="/homework" element={<Suspense fallback={<Loading/>}><Homework /></Suspense>} />
        <Route path="/sql-lab" element={<Suspense fallback={<Loading/>}><SqlLab /></Suspense>} />
        <Route path="/pdf-quiz" element={<Suspense fallback={<Loading/>}><PdfQuiz /></Suspense>} />
        <Route path="/skill-map" element={<Suspense fallback={<Loading/>}><SkillMap /></Suspense>} />
        <Route path="/study-journal" element={<Suspense fallback={<Loading/>}><StudyJournal /></Suspense>} />
        <Route path="/learning-paths" element={<Suspense fallback={<Loading/>}><LearningPaths key="paths" /></Suspense>} />
        <Route path="/diagnostic" element={<Suspense fallback={<Loading/>}><LearningPaths key="diagnostic" diagnostic /></Suspense>} />
        <Route path="/focus" element={<Suspense fallback={<Loading/>}><Focus /></Suspense>} />
        <Route path="/laboratory" element={<Suspense fallback={<Loading/>}><Laboratory /></Suspense>} />
        <Route path="/peer-review" element={<Suspense fallback={<Loading/>}><PeerReview /></Suspense>} />
        <Route path="/live-quiz/:code?" element={<Suspense fallback={<Loading/>}><LiveQuiz /></Suspense>} />
        <Route path="/mobile/study" element={<Suspense fallback={<Loading/>}><MobileStudy /></Suspense>} />
        <Route path="/mobile/menu" element={<Suspense fallback={<Loading/>}><MobileMenu /></Suspense>} />
        <Route path="/oral-exam" element={<Suspense fallback={<Loading/>}><OralExam /></Suspense>} />
        <Route path="/exam-plan" element={<Suspense fallback={<Loading/>}><ExamPlan /></Suspense>} />
        <Route path="/exam" element={<Suspense fallback={<Loading/>}><PracticeMenu key="exam" /></Suspense>} />
        <Route path="/shared-quizzes" element={<Suspense fallback={<Loading/>}><PracticeMenu key="shared" shared /></Suspense>} />
        <Route path="/practice/:practiceId" element={<Suspense fallback={<Loading/>}><PracticeSession /></Suspense>} />
        <Route path="/question-reports" element={<Suspense fallback={<Loading/>}><QuestionReports /></Suspense>} />
        <Route path="/ai-quiz" element={<Suspense fallback={<Loading/>}><GeneratedQuiz /></Suspense>} />
        <Route path="/challenges/:slug" element={<Suspense fallback={<Loading/>}><ChallengeDetail /></Suspense>} />
        <Route path="/my-work/:workId?" element={<MyWork />} />
        <Route path="/my-work/mistakes" element={<StudyMistakes />} />
        <Route path="/my-work/progress" element={<StudyProgress />} />
        <Route path="/my-work/training/:trainingId?" element={<StudyTraining />} />
        <Route path="/materials" element={<Suspense fallback={<Loading/>}><Materials /></Suspense>} />
        <Route path="/subjects" element={<Suspense fallback={<Loading/>}><Subjects /></Suspense>} />
        <Route path="/school" element={<Suspense fallback={<Loading/>}><School /></Suspense>} />
        <Route path="/academy" element={<Suspense fallback={<Loading/>}><Academy /></Suspense>} />
        <Route path="/expeditions" element={<Suspense fallback={<Loading/>}><Expeditions /></Suspense>} />
        <Route path="/company" element={<Suspense fallback={<Loading/>}><Company /></Suspense>} />
        <Route path="/career" element={<Suspense fallback={<Loading/>}><Career /></Suspense>} />
        <Route path="/pro-lab" element={<Suspense fallback={<Loading/>}><ProLab /></Suspense>} />
        <Route path="/dev-lab" element={<Suspense fallback={<Loading/>}><DevLab /></Suspense>} />
        <Route path="/sandbox" element={<Suspense fallback={<Loading/>}><Sandbox /></Suspense>} />
        <Route path="/games/:gameId/:matchId" element={<Suspense fallback={<Loading/>}><Games /></Suspense>} />
        <Route path="/games/:gameId?" element={<Suspense fallback={<Loading/>}><Games /></Suspense>} />
        <Route path="/feed" element={<Feed />} />
        <Route path="/leaderboard" element={<Leaderboard />} />
        <Route path="/orbit/visit/:room" element={<Suspense fallback={<Loading/>}><Orbit /></Suspense>} />
        <Route path="/orbit/economy" element={<Suspense fallback={<Loading/>}><Orbit /></Suspense>} />
        <Route path="/orbit/atlas" element={<Suspense fallback={<Loading/>}><Orbit /></Suspense>} />
        <Route path="/orbit" element={<Suspense fallback={<Loading/>}><Orbit /></Suspense>} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/statistics" element={<Suspense fallback={<Loading/>}><Statistics /></Suspense>} />
        <Route path="/admin-statistics" element={<Suspense fallback={<Loading/>}><AdminStatistics /></Suspense>} />
        <Route path="/friends/:room" element={<DirectChat />} />
        <Route path="/league/cup" element={<Championship />} />
        <Route path="/league" element={<League />} />
        <Route path="/astronomy" element={<Suspense fallback={<Loading/>}><Astronomy /></Suspense>} />
        <Route path="/universe/farm" element={<Suspense fallback={<Loading/>}><Farm /></Suspense>} />
        <Route path="/universe/fishing" element={<Suspense fallback={<Loading/>}><Fishing /></Suspense>} />
        <Route path="/universe/pets" element={<Suspense fallback={<Loading/>}><Pets /></Suspense>} />
        <Route path="/universe/station" element={<Suspense fallback={<Loading/>}><Station /></Suspense>} />
        <Route path="/universe/map" element={<Suspense fallback={<Loading/>}><StarMap /></Suspense>} />
        <Route path="/alliance" element={<Suspense fallback={<Loading/>}><Alliance /></Suspense>} />
        <Route path="/clans" element={<Clans />} />
        <Route path="/channels/:id?" element={<Channels />} />
        <Route path="/social" element={<Suspense fallback={<Loading/>}><Social /></Suspense>} />
        <Route path="/friends" element={<Friends />} />
        <Route path="/profiles/:username" element={<PublicProfile />} />
        <Route path="/title-cases" element={<Suspense fallback={<Loading/>}><TitleCases key="titles" /></Suspense>} />
        <Route path="/badge-cases" element={<Suspense fallback={<Loading/>}><TitleCases key="icons" icons /></Suspense>} />
        <Route path="/achievements" element={<Achievements />} />
        <Route path="/assistant/:threadId?" element={<Suspense fallback={<Loading/>}><AssistantChat /></Suspense>} />
        <Route path="/login/:provider" element={<SocialCallback />} />
        <Route path="/reset-password" element={<Recovery />} />
        <Route path="/login" element={<Login />} />
        <Route path="/notes" element={<Notes />} />
        <Route path="/news" element={<News />} />
        <Route path="/about" element={<About />} />
        <Route path="/notifications" element={<Notifications />} />
        <Route path="*" element={<section className="lost74"><strong>404</strong><h1>Страница не найдена</h1><a href="/dashboard">Учебный обзор →</a></section>}/>
      </Route>
    </Routes></>
  );
}









