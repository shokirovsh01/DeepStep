from django.contrib import admin

from .models import AIReview, CriterionFeedback


class CriterionFeedbackInline(admin.TabularInline):
    model = CriterionFeedback
    extra = 1


@admin.register(AIReview)
class AIReviewAdmin(admin.ModelAdmin):
    list_display = ("submission", "score", "created_at")
    search_fields = ("summary", "strengths", "improvements", "submission__branch__title")
    inlines = [CriterionFeedbackInline]


@admin.register(CriterionFeedback)
class CriterionFeedbackAdmin(admin.ModelAdmin):
    list_display = ("review", "criterion", "passed")
    search_fields = ("comment", "criterion__title")
    list_filter = ("passed",)
