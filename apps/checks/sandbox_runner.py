import json
import os
import signal
import subprocess
import sys
from pathlib import Path
from socketserver import StreamRequestHandler, ThreadingUnixStreamServer
from tempfile import TemporaryDirectory
from threading import BoundedSemaphore, Thread

from .sandbox import LANGUAGES, REQUEST_LIMIT, SandboxUnavailable, format_output, read_output

SOURCES = {"javascript": "main.js", "cpp": "main.cpp", "rust": "main.rs", "go": "main.go"}
USER = GROUP = 65534
job_slot = BoundedSemaphore()


def execute(language, code):
    _, command, timeout = LANGUAGES[language]
    command = command.split(" && ", 1)[1]  # The server has already written the source file.
    with TemporaryDirectory(dir="/jobs") as directory:
        folder = Path(directory)
        source = folder / SOURCES[language]
        source.write_text(code, encoding="utf-8")
        os.chown(folder, USER, GROUP)
        env = {
            "PATH": os.defpath + ":/usr/local/bin",
            "HOME": directory, "TMPDIR": directory,
            "GOCACHE": str(folder / "go-cache"), "GOMAXPROCS": "2",
            "GOPROXY": "off", "GOTOOLCHAIN": "local", "GOENV": "off",
        }
        args = [sys.executable, str(Path(__file__).with_name("sandbox_child.py")),
                str(timeout + 1), "/bin/sh", "-c", command]
        stdout, stderr = bytearray(), bytearray()
        with subprocess.Popen(
            args, cwd=directory, env=env, stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE, stderr=subprocess.PIPE,
            user=USER, group=GROUP, extra_groups=(), start_new_session=True,
        ) as process:
            readers = [Thread(target=read_output, args=(process.stdout, stdout)),
                       Thread(target=read_output, args=(process.stderr, stderr))]
            for reader in readers:
                reader.start()
            try:
                exit_code = process.wait(timeout=timeout)
            except subprocess.TimeoutExpired:
                exit_code = None
            finally:
                try:
                    os.killpg(process.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
                for reader in readers:
                    reader.join()
        if exit_code == 125 and not stdout and not stderr:
            raise SandboxUnavailable
        return {
            "status": "timeout" if exit_code is None else "success" if exit_code == 0 else "error",
            "exit_code": exit_code,
            "stdout": format_output(stdout),
            "stderr": format_output(stderr),
        }


class Job(StreamRequestHandler):
    timeout = 5

    def handle(self):
        result = {"status": "unavailable"}
        try:
            data = self.rfile.readline(REQUEST_LIMIT + 1)
            if len(data) > REQUEST_LIMIT or not data.endswith(b"\n"):
                return
            language, code = json.loads(data)
            valid = language in SOURCES and isinstance(code, str) and code.strip() and len(code) <= 16000
            if valid and job_slot.acquire(blocking=False):
                try:
                    result = execute(language, code)
                finally:
                    job_slot.release()
        except (OSError, TypeError, ValueError, SandboxUnavailable):
            pass
        try:
            self.wfile.write(json.dumps(result).encode("utf-8") + b"\n")
        except OSError:
            pass


if __name__ == "__main__":
    address = Path(sys.argv[1])
    address.unlink(missing_ok=True)
    Path("/jobs").chmod(0o755)
    with ThreadingUnixStreamServer(str(address), Job) as server:
        os.chmod(address, 0o660)
        server.serve_forever()
