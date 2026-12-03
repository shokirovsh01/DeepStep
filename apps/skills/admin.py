from django.contrib import admin

from .models import NewsArticle, Skill, SkillCategory, StaticPage


@admin.register(SkillCategory)
class SkillCategoryAdmin(admin.ModelAdmin):
    list_display = ("name", "slug", "quiz_group")
    list_filter = ("quiz_group",)
    search_fields = ("name", "slug", "description")
    prepopulated_fields = {"slug": ("name",)}


@admin.register(Skill)
class SkillAdmin(admin.ModelAdmin):
    list_display = ("title", "slug", "category")
    search_fields = ("title", "slug", "description")
    list_filter = ("category",)
    prepopulated_fields = {"slug": ("title",)}


@admin.register(NewsArticle)
class NewsArticleAdmin(admin.ModelAdmin):
    list_display = ("title", "slug", "is_published", "created_at")
    search_fields = ("title", "content")
    list_filter = ("is_published", "created_at")
    prepopulated_fields = {"slug": ("title",)}


@admin.register(StaticPage)
class StaticPageAdmin(admin.ModelAdmin):
    list_display = ("page_type", "title", "updated_at")
    search_fields = ("title", "content")
