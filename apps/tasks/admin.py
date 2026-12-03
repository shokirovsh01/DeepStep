from django.contrib import admin

from .models import Challenge, EvaluationCriterion, QuizQuestion


class EvaluationCriterionInline(admin.TabularInline):
    model = EvaluationCriterion
    extra = 1


@admin.register(Challenge)
class ChallengeAdmin(admin.ModelAdmin):
    list_display = ("title", "slug", "difficulty", "is_published", "created_at")
    search_fields = ("title", "slug", "description")
    list_filter = ("difficulty", "is_published")
    prepopulated_fields = {"slug": ("title",)}
    filter_horizontal = ("skills",)
    inlines = [EvaluationCriterionInline]


@admin.register(EvaluationCriterion)
class EvaluationCriterionAdmin(admin.ModelAdmin):
    list_display = ("title", "challenge", "max_score")
    search_fields = ("title", "description", "challenge__title")


@admin.register(QuizQuestion)
class QuizQuestionAdmin(admin.ModelAdmin):
    list_display = ("prompt", "category", "difficulty", "correct_index", "is_published")
    list_editable = ("difficulty",)
    list_filter = ("category", "difficulty", "is_published")
    search_fields = ("prompt", "explanation")
