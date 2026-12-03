from drf_spectacular.utils import extend_schema
from rest_framework.generics import GenericAPIView
from rest_framework.response import Response

from .models import NewsArticle, SkillCategory, StaticPage
from .serializers import (
    NewsArticleSerializer,
    SkillCategorySerializer,
    StaticPageSerializer,
)


class SkillCategoryListView(GenericAPIView):
    queryset = SkillCategory.objects.all()
    serializer_class = SkillCategorySerializer

    @extend_schema(responses=SkillCategorySerializer(many=True))
    def get(self, request):
        queryset = SkillCategory.objects.prefetch_related("skills").order_by("name")
        return Response(self.get_serializer(queryset, many=True).data)


class NewsListView(GenericAPIView):
    queryset = NewsArticle.objects.all()
    serializer_class = NewsArticleSerializer

    @extend_schema(responses=NewsArticleSerializer(many=True))
    def get(self, request):
        queryset = NewsArticle.objects.filter(is_published=True).order_by("-created_at")
        return Response(self.get_serializer(queryset, many=True).data)


class StaticPageView(GenericAPIView):
    queryset = StaticPage.objects.all()
    serializer_class = StaticPageSerializer

    def get(self, request, page_type):
        try:
            page = StaticPage.objects.get(page_type=page_type)
            return Response(self.get_serializer(page).data)
        except StaticPage.DoesNotExist:
            return Response({"detail": "Page not found."}, status=404)
