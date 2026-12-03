import ast
import json
import os
import socket
import subprocess
from tempfile import TemporaryFile
from threading import Thread
from traceback import format_exception_only
from uuid import uuid4

OUTPUT_LIMIT = 16 * 1024
REQUEST_LIMIT = 100_000
RESPONSE_LIMIT = OUTPUT_LIMIT * 12 + 4096
LANGUAGES = {
    "python": (
        "python:3.12-slim",
        "cat > main.py && python -I -m py_compile main.py && python -I -u main.py",
        10,
    ),
    "javascript": (
        "node:24-slim",
        "cat > main.js && node --check main.js && node main.js",
        10,
    ),
    "cpp": (
        "gcc:14",
        "cat > main.cpp && g++ -std=c++20 main.cpp -o main && ./main",
        30,
    ),
    "rust": (
        "rust:1-slim",
        "cat > main.rs && rustc main.rs -o main && ./main",
        30,
    ),
    "go": (
        "golang:1",
        "cat > main.go && go build -o main main.go && ./main",
        60,
    ),
}


class SandboxUnavailable(Exception):
    pass


def run_through_socket(path, language, code):
    data = json.dumps([language, code], ensure_ascii=False).encode("utf-8") + b"\n"
    try:
        with socket.socket(socket.AF_UNIX) as client:
            client.settimeout(LANGUAGES[language][2] + 15)
            client.connect(path)
            client.sendall(data)
            with client.makefile("rb") as reply:
                line = reply.readline(RESPONSE_LIMIT + 1)
        if len(line) > RESPONSE_LIMIT or not line.endswith(b"\n"):
            raise SandboxUnavailable
        result = json.loads(line)
    except (OSError, ValueError) as error:
        raise SandboxUnavailable from error

    if not isinstance(result, dict) or result.get("status") not in ("success", "error", "timeout"):
        raise SandboxUnavailable
    return result


def check_syntax(language, code):
    result = {"status": "syntax_ok", "exit_code": None, "stdout": "", "stderr": ""}
    if language == "python":
        from pyflakes.checker import Checker
        from pyflakes.messages import UndefinedLocal, UndefinedName

        try:
            compile(code, "main.py", "exec", dont_inherit=True)
            findings = Checker(ast.parse(code), filename="main.py").messages
        except SyntaxError as error:
            result.update(status="error", stderr="".join(format_exception_only(type(error), error)))
        except RecursionError:
            result.update(status="error", stderr="This expression is too deeply nested to check.")
        else:
            errors = [str(item) for item in findings if isinstance(item, (UndefinedName, UndefinedLocal))]
            if errors:
                result.update(
                    status="error",
                    diagnostic="undefined_name",
                    stderr=format_output("\n".join(errors).encode("utf-8")),
                )
    elif language == "javascript":
        env = os.environ.copy()
        env.pop("NODE_OPTIONS", None)
        try:
            process = subprocess.run(
                ["node", "--check", "-"],
                input=code.encode("utf-8"),
                capture_output=True,
                env=env,
                timeout=5,
            )
        except (OSError, subprocess.TimeoutExpired) as error:
            raise SandboxUnavailable from error
        if process.returncode != 0:
            result.update(status="error", stderr=format_output(process.stderr))
    else:
        result["status"] = "execution_disabled"

    return result


def read_output(pipe, buffer):
    with pipe:
        while chunk := pipe.read1(4096):
            remaining = OUTPUT_LIMIT + 1 - len(buffer)
            if remaining > 0:
                buffer.extend(chunk[:remaining])


def format_output(buffer):
    text = bytes(buffer[:OUTPUT_LIMIT]).decode("utf-8", errors="replace")
    return text + "\n[…]" if len(buffer) > OUTPUT_LIMIT else text


def stop_container(name):
    try:
        subprocess.run(
            ["docker", "rm", "-f", name],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=5,
        )
    except (OSError, subprocess.TimeoutExpired):
        pass


def run_code(language, code):
    image, command, timeout = LANGUAGES[language]
    name = f"deepstep-sandbox-{uuid4().hex}"
    docker_args = [
        "docker", "run", "--rm", "--interactive", "--name", name,
        "--pull", "never", "--network", "none", "--read-only",
        "--user", "65534:65534", "--cap-drop", "ALL",
        "--security-opt", "no-new-privileges", "--init",
        "--cpus", "1", "--memory", "512m", "--memory-swap", "512m",
        "--pids-limit", "64", "--log-driver", "none",
        "--tmpfs", "/work:rw,exec,nosuid,nodev,size=256m,mode=1777",
        "--workdir", "/work",
        "--env", "HOME=/work", "--env", "TMPDIR=/work",
        "--env", "GOCACHE=/work/go-cache", "--env", "GOMAXPROCS=2",
        "--entrypoint", "/usr/bin/timeout", image, "-k", "1s",
        f"{timeout}s", "/bin/sh", "-c", command,
    ]
    stdout = bytearray()
    stderr = bytearray()
    timed_out = False
    try:
        with TemporaryFile() as source:
            source.write(code.encode("utf-8"))
            source.seek(0)
            with subprocess.Popen(
                docker_args, stdin=source, stdout=subprocess.PIPE, stderr=subprocess.PIPE
            ) as process:
                readers = [
                    Thread(target=read_output, args=(process.stdout, stdout)),
                    Thread(target=read_output, args=(process.stderr, stderr)),
                ]
                for reader in readers:
                    reader.start()
                try:
                    exit_code = process.wait(timeout=timeout + 5)
                except subprocess.TimeoutExpired:
                    timed_out = True
                    exit_code = None
                    process.kill()
                    stop_container(name)
                for reader in readers:
                    reader.join()
    except OSError as error:
        raise SandboxUnavailable from error

    if exit_code and stderr.startswith((b"docker:", b"Error response from daemon:")):
        raise SandboxUnavailable

    if timed_out or exit_code == 124:
        status = "timeout"
    elif exit_code == 0:
        status = "success"
    else:
        status = "error"

    return {
        "status": status,
        "exit_code": exit_code,
        "stdout": format_output(stdout),
        "stderr": format_output(stderr),
    }
