from django.contrib import admin

from .models import SolutionBranch, SubmissionVersion


class SubmissionVersionInline(admin.TabularInline):
    model = SubmissionVersion
    extra = 1


@admin.register(SolutionBranch)
class SolutionBranchAdmin(admin.ModelAdmin):
    list_display = ("title", "user", "challenge", "is_active", "created_at")
    search_fields = ("title", "approach_summary", "user__username", "challenge__title")
    list_filter = ("is_active",)
    inlines = [SubmissionVersionInline]


@admin.register(SubmissionVersion)
class SubmissionVersionAdmin(admin.ModelAdmin):
    list_display = (
        "branch",
        "version_number",
        "status",
        "created_at",
    )
    search_fields = ("code_or_answer", "notes", "branch__title")
    list_filter = ("status",)
