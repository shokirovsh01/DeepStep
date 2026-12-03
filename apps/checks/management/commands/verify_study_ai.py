import sys
from io import TextIOWrapper

from django.core.management.base import BaseCommand, CommandError

from apps.checks.services import demo_mode, mentor_api_key
from apps.checks.study import SUBJECTS, StudyInputSerializer, review_study
from apps.checks.study_cases import EXPECTED, sample_submission


class Command(BaseCommand):
    help = "Check the configured vision model on synthetic worksheets."

    def add_arguments(self, parser):
        parser.add_argument("--subject", choices=SUBJECTS, help="Limit the run to one subject.")
        parser.add_argument("--case", choices=tuple(EXPECTED), help="Limit the run to one case.")
        parser.add_argument("--locale", choices=("ru", "en", "tg"), default="ru")
        parser.add_argument("--extended", action="store_true", help="Use another problem in each subject.")
        parser.add_argument("--text", action="store_true", help="Check text rather than photos.")

    def handle(self, *args, **options):
        if isinstance(sys.stdout, TextIOWrapper):
            sys.stdout.reconfigure(errors="backslashreplace")
        if not mentor_api_key():
            raise CommandError("The selected AI provider has no API key. Configure it before running the live check.")
        if demo_mode():
            raise CommandError("The live check requires AI_DEMO_MODE=false.")

        subjects = [options["subject"]] if options["subject"] else SUBJECTS
        cases = [options["case"]] if options["case"] else list(EXPECTED)
        if options["text"]:
            if options["case"] == "unreadable":
                raise CommandError("The unreadable case requires a photo.")
            cases = [case for case in cases if case != "unreadable"]
        failures = 0

        for subject in subjects:
            for case in cases:
                sample = sample_submission(
                    subject, case, options["locale"], extended=options["extended"], text=options["text"],
                )
                form = StudyInputSerializer(data=sample)
                form.is_valid(raise_exception=True)
                result = review_study(form.validated_data)
                label = f"{subject}/{case}"
                if result is None:
                    self.stdout.write(self.style.ERROR(f"{label}: no usable feedback"))
                    failures += 1
                    continue

                verdict = result["verdict"]
                if verdict in EXPECTED[case]:
                    self.stdout.write(self.style.SUCCESS(f"{label}: {verdict}"))
                else:
                    self.stdout.write(self.style.ERROR(f"{label}: unexpected verdict {verdict}"))
                    failures += 1
                self.stdout.write(f"  {result['summary']}")
                for step in result["steps"]:
                    self.stdout.write(f"  - {step}")
                for improvement in result["improvements"]:
                    self.stdout.write(f"  → {improvement}")

        if failures:
            raise CommandError(f"{failures} synthetic case(s) did not meet the expected verdict.")
        self.stdout.write("Verdicts matched. Review the explanations against the worksheet steps.")
