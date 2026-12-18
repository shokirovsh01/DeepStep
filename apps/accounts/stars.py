import re

from django.db import transaction
from server import contracts
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Orbit


@contracts.stars
class StarsView(APIView):
    """Merge personal study milestones. These never determine rewards or XP."""
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request):
        items = request.data.get("completed") if isinstance(request.data, dict) else None
        if not isinstance(items, list) or len(items) > 256 or any(
            not isinstance(s, str) or not re.fullmatch(r"[a-zA-Z0-9_-]{1,64}", s)
            for s in items
        ):
            return Response(status=400)
        if request.data.get("username") != request.user.username:
            return Response(status=403)
        orbit, _ = Orbit.objects.select_for_update().get_or_create(user=request.user)
        old = orbit.state.get("study_stars", [])
        merged = sorted(set(old).union(items))
        if len(merged) > 256:
            return Response(status=400)
        resume = request.data.get("resume")
        if resume is not None and (not isinstance(resume,str) or not re.fullmatch(r"[a-zA-Z0-9_-]{1,64}",resume)):
            return Response(status=400)
        if merged != old or (resume and resume != orbit.state.get("last_lesson")):
            if resume:
                orbit.state["last_lesson"] = resume
            orbit.state["study_stars"] = merged
            orbit.version += 1
            orbit.save(update_fields=["state", "version"])
        return Response({"completed": merged, "resume": orbit.state.get("last_lesson","")}, headers={"Cache-Control": "private, no-store"})

