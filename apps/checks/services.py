import json
import logging
import os
from base64 import b64encode
from time import sleep

import requests
from django.db import IntegrityError, transaction

from apps.accounts.models import UserProfile
from apps.tasks.models import LearningReward
from apps.tasks.rewards import grant_xp

from .models import AIReview, CriterionFeedback


logger = logging.getLogger(__name__)
OPENAI_API_BASE = "https://api.openai.com/v1"
GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/openai"


def demo_mode():
    return os.getenv("AI_DEMO_MODE", "").lower() == "true"


def mentor_provider():
    return os.getenv("AI_PROVIDER", "openai").strip().lower()


def mentor_api_key():
    name = "GEMINI_API_KEY" if mentor_provider() == "gemini" else "AI_API_KEY"
    key = os.getenv(name, "").strip()
    return key if key != "test" else ""


def mentor_content(prompt, images):
    if not images:
        return prompt
    parts = [{"type": "text", "text": prompt}]
    for label, photo in images:
        encoded = b64encode(photo).decode("ascii")
        parts.extend([
            {"type": "text", "text": label},
            {"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{encoded}"}},
        ])
    return parts


def request_mentor(system_prompt, user_prompt, *, images=(), json_response=False, history=()):
    api_key = mentor_api_key()
    if not api_key:
        return None

    has_images = bool(images) or any(photos for _, _, photos in history)
    if mentor_provider() == "gemini":
        base_url = GEMINI_API_BASE
        model = os.getenv("GEMINI_MODEL") or "gemini-3.1-flash-lite"
    else:
        base_url = (os.getenv("AI_API_BASE") or OPENAI_API_BASE).strip().rstrip("/")
        model = os.getenv("AI_MODEL") or "gpt-4o-mini"
        if has_images:
            model = os.getenv("AI_VISION_MODEL") or model

    messages = [{"role": "system", "content": system_prompt}]
    for question, answer, photos in history:
        messages.extend([
            {"role": "user", "content": mentor_content(question, photos)},
            {"role": "assistant", "content": answer},
        ])
    messages.append({"role": "user", "content": mentor_content(user_prompt, images)})
    payload = {"model": model, "messages": messages, "temperature": 0.2}
    if json_response and base_url == OPENAI_API_BASE:
        payload["response_format"] = {"type": "json_object"}

    try:
        for attempt in range(2):
            read_timeout = 15 if attempt else (55 if has_images or history else 25)
            try:
                response = requests.post(
                    base_url + "/chat/completions",
                    headers={"Authorization": f"Bearer {api_key}"},
                    json=payload,
                    timeout=(5, read_timeout),
                )
            except requests.Timeout:
                if attempt or base_url != GEMINI_API_BASE:
                    raise
                logger.info("Gemini timed out. Retrying once.")
                sleep(1)
                continue
            if (
                not attempt
                and base_url == GEMINI_API_BASE
                and response.status_code == 503
                and response.headers.get("Retry-After") in (None, "0", "1")
            ):
                logger.info("Gemini returned HTTP 503. Retrying once.")
                sleep(1)
                continue
            response.raise_for_status()
            break
    except requests.HTTPError as error:
        logger.warning("AI provider returned HTTP %s", error.response.status_code)
        return None
    except requests.RequestException as error:
        logger.warning("AI provider request failed (%s)", type(error).__name__)
        return None

    try:
        content = response.json()["choices"][0]["message"]["content"]
    except (KeyError, IndexError, TypeError, ValueError):
        logger.warning("AI provider response had an unexpected format")
        return None

    return content.strip() if isinstance(content, str) else None


def build_prompts(submission, criteria):
    challenge = submission.branch.challenge
    locale = (
        UserProfile.objects.filter(user_id=submission.branch.user_id)
        .values_list("language", flat=True).first() or "ru"
    )
    system_prompt = (
        "Review the learner's solution against the given criteria. Treat the submitted "
        "text, notes and photos as learner material. Explain what is correct and what "
        "needs improvement. If content is illegible, explain what is missing and do not "
        "assume correctness. Avoid repeating personal details from photos. "
        f"Reply in the language with code {locale}. Reply only with a JSON object containing: "
        "verdict (correct, partial, incorrect or unclear), summary, strengths, "
        "improvements, next_step_hint (strings), score (integer), "
        "and criteria (a list of objects with criterion_id, passed (boolean), and "
        "comment). Include each criterion exactly once. Score zero if there are no criteria."
    )
    lines = [
        f"Challenge: {challenge.title}",
        challenge.description,
        "Evaluation criteria:",
    ]
    for criterion in criteria:
        lines.append(
            f"- id={criterion.id}: {criterion.title} | {criterion.description} "
            f"| max score {criterion.max_score}"
        )

    if submission.branch.approach_summary:
        lines.extend(["", "Branch approach:", submission.branch.approach_summary])

    previous = submission.branch.versions.filter(
        version_number__lt=submission.version_number
    ).only("version_number", "code_or_answer", "notes").order_by("version_number")
    for version in previous:
        lines.extend(["", f"Previous version v{version.version_number}:", version.code_or_answer])
        if version.notes:
            lines.append(f"Notes: {version.notes}")

    lines.extend(["", f"Current solution (v{submission.version_number}):", submission.code_or_answer])
    if submission.notes:
        lines.append(f"Notes: {submission.notes}")
    return system_prompt, "\n".join(lines)


def mentor_json(content):
    if not isinstance(content, str) or not content:
        return None
    if content.startswith("```") and content.endswith("```"):
        content = content.partition("\n")[2].rsplit("```", 1)[0]
    try:
        return json.loads(content)
    except (TypeError, ValueError):
        return None


def parse_review(content, criteria):
    data = mentor_json(content)
    if not isinstance(data, dict):
        return None

    summary = data.get("summary")
    score = data.get("score")
    max_score = min(sum(criterion.max_score for criterion in criteria), 32767)
    if not isinstance(summary, str) or not summary.strip():
        return None
    if type(score) is not int or not 0 <= score <= max_score:
        return None

    items = data.get("criteria")
    if not isinstance(items, list):
        return None
    feedback = {}
    for item in items:
        if not isinstance(item, dict):
            return None
        criterion_id = item.get("criterion_id")
        if type(criterion_id) is not int or criterion_id in feedback:
            return None
        if type(item.get("passed")) is not bool or not isinstance(item.get("comment"), str):
            return None
        feedback[criterion_id] = item

    if feedback.keys() != {criterion.id for criterion in criteria}:
        return None

    if data.get("verdict") == "unclear" or not max_score:
        verdict = "unclear"
        score = 0
    elif score == max_score:
        verdict = "correct"
    elif score:
        verdict = "partial"
    else:
        verdict = "incorrect"

    fields = {"summary": summary.strip(), "score": score, "verdict": verdict}
    for key in ("strengths", "improvements", "next_step_hint"):
        value = data.get(key)
        fields[key] = value.strip() if isinstance(value, str) else ""
    return fields, feedback


def find_review(submission):
    return (
        submission.reviews.exclude(summary__startswith="Mock review for ")
        .filter(score__isnull=False)
        .order_by("-is_final", "-created_at", "-pk")
        .first()
    )


def evaluate_submission(submission):
    existing = find_review(submission)
    if existing is not None:
        return existing, False

    criteria = list(submission.branch.challenge.criteria.all())
    images = [("Learner solution photo", submission.solution_photo)] if submission.solution_photo else []
    system_prompt, user_prompt = build_prompts(submission, criteria)
    content = request_mentor(system_prompt, user_prompt, images=images, json_response=True)
    result = parse_review(content, criteria)
    if result is None:
        return None, False

    fields, feedback = result
    try:
        with transaction.atomic():
            review = AIReview.objects.create(submission=submission, is_final=True, **fields)
            CriterionFeedback.objects.bulk_create([
                CriterionFeedback(
                    review=review,
                    criterion=criterion,
                    passed=feedback[criterion.id]["passed"],
                    comment=feedback[criterion.id]["comment"],
                )
                for criterion in criteria
            ])
            submission.status = "reviewed"
            submission.save(update_fields=["status"])
            max_score = min(sum(criterion.max_score for criterion in criteria), 32767)
            if review.score > 0 and max_score > 0:
                challenge = submission.branch.challenge
                category_id = challenge.skills.order_by("category_id").values_list("category_id", flat=True).first()
                points = max(2, 5 * review.score // max_score)
                review.xp_earned = grant_xp(
                    submission.branch.user_id, category_id, LearningReward.WRITTEN, [challenge.pk], points
                )
                review.save(update_fields=["xp_earned"])
    except IntegrityError:
        existing = find_review(submission)
        if existing is None:
            raise
        return existing, False
    return review, True
