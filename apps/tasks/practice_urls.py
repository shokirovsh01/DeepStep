from .bank_admin import BankList, BankDetail
from .social import LiveJoinView
from django.urls import path

from apps.accounts.conversations import GroupChatMembersView, GroupChatView

from .assessment import AssessmentDetailView, GroupAssessmentsView
from .board import GroupBoardView
from .activity import StudyJournalView, StudySprintView
from .homework import HomeworkItemView, HomeworkView
from .groups import StudyGroupAssignView, StudyGroupDetailView, StudyGroupFeedbackView, StudyGroupsView
from .social import LiveAdvanceView, LiveCreateView, LiveDetailView, PeerDetailView, PeerRequestsView
from .recall import RecallCardsView, RecallCardView, RecallFromResultView, RecallImportView
from .planner import PracticeDraftView, PersonalSearchView, StudyPlanView, TodayView
from .materials import AnswerReasonView, MaterialQuizView
from .practice import BankQuestionsView, PracticeDetailView, PracticeListView
from .vocabulary import VocabularyView
from .reports import QuestionReportAdminView, QuestionReportView

from .worksheet import WorksheetStateView

from .courses import GroupCoursesView, IssueCertificate, VerifyCertificate

from .community import Community

urlpatterns = [
    path("groups/<uuid:pk>/community/", Community.as_view()),
    path("certificates/<uuid:code>/", VerifyCertificate.as_view(), name="verify-course"),
    path("groups/<uuid:pk>/courses/<int:course_id>/certificate/", IssueCertificate.as_view(), name="issue-course"),
    path("groups/<uuid:pk>/courses/", GroupCoursesView.as_view(), name="group-courses"),
    path("worksheet/", WorksheetStateView.as_view(), name="worksheet-state"),
    path("", PracticeListView.as_view(), name="practice-list"),
    path("homework/", HomeworkView.as_view(), name="homework"),
    path("homework/<int:pk>/", HomeworkItemView.as_view(), name="homework-item"),
    path("vocabulary/", VocabularyView.as_view(), name="vocabulary"),
    path("review-cards/", RecallCardsView.as_view(), name="recall-cards"),
    path("today/", TodayView.as_view(), name="practice-today"),
    path("journal/", StudyJournalView.as_view(), name="study-journal"),
    path("sprint/", StudySprintView.as_view(), name="study-sprint"),
    path("study-plan/", StudyPlanView.as_view(), name="study-plan"),
    path("search/", PersonalSearchView.as_view(), name="personal-search"),
    path("draft/<slug:target>/", PracticeDraftView.as_view(), name="practice-draft"),
    path("review-cards/from-result/", RecallFromResultView.as_view(), name="recall-from-result"),
    path("review-cards/import/", RecallImportView.as_view(), name="recall-import"),
    path("review-cards/<int:pk>/", RecallCardView.as_view(), name="recall-card"),
    path("groups/", StudyGroupsView.as_view(), name="study-groups"),
    path("groups/<uuid:pk>/", StudyGroupDetailView.as_view(), name="study-group"),
    path("groups/<uuid:pk>/chat/", GroupChatView.as_view(), name="group-chat"),
    path("groups/<uuid:pk>/chat/members/", GroupChatMembersView.as_view(), name="group-chat-members"),
    path("groups/<uuid:pk>/board/", GroupBoardView.as_view(), name="group-board"),
    path("groups/<uuid:pk>/assessments/", GroupAssessmentsView.as_view(), name="group-assessments"),
    path("assessments/<uuid:pk>/", AssessmentDetailView.as_view(), name="assessment-detail"),
    path("groups/<uuid:pk>/assign/", StudyGroupAssignView.as_view(), name="study-group-assign"),
    path("groups/<uuid:pk>/feedback/", StudyGroupFeedbackView.as_view(), name="study-group-feedback"),
    path("peer/", PeerRequestsView.as_view(), name="peer-requests"),
    path("peer/<int:pk>/", PeerDetailView.as_view(), name="peer-request"),
    path("live/<slug:code>/join/", LiveJoinView.as_view()),
    path("live/", LiveCreateView.as_view(), name="live-quiz-create"),
    path("live/<slug:code>/", LiveDetailView.as_view(), name="live-quiz"),
    path("live/<slug:code>/advance/", LiveAdvanceView.as_view(), name="live-quiz-advance"),
    path("from-material/", MaterialQuizView.as_view(), name="practice-from-material"),
    path("<uuid:pk>/reasoning/", AnswerReasonView.as_view(), name="practice-answer-reasoning"),
    path("bank/", BankQuestionsView.as_view(), name="practice-bank"),
    path("bank-admin/", BankList.as_view()),
    path("bank-admin/<int:pk>/", BankDetail.as_view()),
    path("reports/", QuestionReportView.as_view(), name="question-report-create"),
    path("reports/admin/", QuestionReportAdminView.as_view(http_method_names=["get", "options"]), name="question-reports-admin"),
    path("reports/admin/<int:pk>/", QuestionReportAdminView.as_view(http_method_names=["patch", "options"]), name="question-report-resolve"),
    path("<uuid:pk>/", PracticeDetailView.as_view(), name="practice-detail"),
]
