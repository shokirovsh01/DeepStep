from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from .sandbox import SandboxUnavailable


@override_settings(SANDBOX_USE_DOCKER=True)
class SandboxTests(TestCase):
    @patch("apps.checks.sandbox_view.run_code")
    def test_browser_projects(self, run_code):
        for language in ["python", "javascript", "cpp"]:
            response = self.client.post(self.url, {**self.data, "language":language, "browser_project":True}, format="json")
            if language == "cpp":
                self.assertEqual(response.status_code, 400)
            else:
                self.assertEqual(response.json(), {"mode":"local", "status":"project_ready"})
        run_code.assert_not_called()

    url = "/api/v1/sandbox/run/"
    data = {"language": "python", "code": "print(40 + 2)", "locale": "en"}

    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.client.force_authenticate(get_user_model().objects.create(username="sandbox-user"))

    @patch("apps.checks.sandbox_view.request_mentor")
    @patch("apps.checks.sandbox_view.run_code")
    def test_success_does_not_call_mentor(self, run_code, mentor):
        run_code.return_value = {"status": "success", "exit_code": 0, "stdout": "42\n", "stderr": ""}
        response = self.client.post(self.url, self.data, format="json")
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()["stdout"], "42\n")
        self.assertIsNone(response.json()["hint"])
        mentor.assert_not_called()

    @patch("apps.checks.sandbox_view.request_mentor", return_value="Fix the expression on line 1.")
    @patch("apps.checks.sandbox_view.run_code")
    def test_failure_keeps_diagnostics_and_adds_hint(self, run_code, mentor):
        run_code.return_value = {"status": "error", "exit_code": 1, "stdout": "", "stderr": "SyntaxError"}
        response = self.client.post(self.url, {**self.data, "code": "print("}, format="json")
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()["stderr"], "SyntaxError")
        self.assertEqual(response.json()["hint"], "Fix the expression on line 1.")
        self.assertIn("1: print(", mentor.call_args.args[1])

    @override_settings(SANDBOX_USE_DOCKER=False)
    @patch("apps.checks.sandbox_view.run_code")
    @patch("apps.checks.sandbox_view.request_mentor", return_value="Close the parenthesis.")
    def test_local_mode_checks_syntax_without_running_code(self, mentor, run_code):
        valid = self.client.post(
            self.url, {**self.data, "code": "raise RuntimeError('must not run')"}, format="json"
        )
        invalid = self.client.post(
            self.url, {**self.data, "code": "print("}, format="json"
        )
        cpp = self.client.post(self.url, {**self.data, "language": "cpp"}, format="json")

        self.assertEqual(valid.json()["status"], "syntax_ok")
        self.assertEqual(valid.json()["stdout"], "")
        self.assertEqual(invalid.json()["status"], "error")
        self.assertIn("line 1", invalid.json()["stderr"])
        self.assertEqual(invalid.json()["hint"], "Close the parenthesis.")
        self.assertEqual(cpp.json()["status"], "execution_disabled")
        mentor.assert_called_once()
        run_code.assert_not_called()

    @override_settings(SANDBOX_USE_DOCKER=False)
    @patch("apps.checks.sandbox_view.request_mentor", return_value=None)
    def test_local_python_reports_undefined_name(self, mentor):
        invalid = self.client.post(
            self.url, {**self.data, "code": "print(a+1)"}, format="json"
        )
        self.assertEqual(invalid.status_code, 200, invalid.content)
        self.assertEqual(invalid.json()["status"], "error")
        self.assertEqual(invalid.json()["diagnostic"], "undefined_name")
        self.assertIn("main.py:1:7: undefined name 'a'", invalid.json()["stderr"])

        valid = self.client.post(
            self.url, {**self.data, "code": "a = 2\nprint(a+1)"}, format="json"
        )
        self.assertEqual(valid.json()["status"], "syntax_ok")
        self.assertEqual(valid.json()["stdout"], "")
        mentor.assert_called_once()

    @override_settings(SANDBOX_USE_DOCKER=False, SANDBOX_RUNNER_SOCKET="/run/sandbox.sock")
    @patch("apps.checks.sandbox_view.run_through_socket")
    def test_compiler_languages_use_the_private_runner(self, run):
        run.return_value = {"status": "success", "exit_code": 0, "stdout": "42\n", "stderr": ""}
        for language in ("javascript", "cpp", "rust", "go"):
            with self.subTest(language=language):
                response = self.client.post(self.url, {**self.data, "language": language}, format="json")
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json()["mode"], "docker")
                self.assertEqual(response.json()["stdout"], "42\n")
                run.assert_called_with("/run/sandbox.sock", language, self.data["code"])

        python = self.client.post(self.url, self.data, format="json")
        self.assertEqual(python.json()["status"], "syntax_ok")
        self.assertEqual(python.json()["mode"], "local")
        self.assertEqual(run.call_count, 4)

    @patch("apps.checks.sandbox_view.run_code", side_effect=SandboxUnavailable)
    def test_unavailable_runner_returns_503(self, run_code):
        response = self.client.post(self.url, self.data, format="json")
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json()["code"], "sandbox_unavailable")
