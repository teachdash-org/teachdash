#!/usr/bin/env python3
"""Tests of scripts/llm-bridge against a fake `claude`. Run as: python3 -I scripts/test-llm-bridge.py

The real `claude` is never started and no .env is read: PATH, HOME and the env file are the
tests' own, and the module refuses to run if `claude` on PATH is not the fake.

With --installed-claude it instead checks what the bridge relies on in the installed `claude`,
and runs none of the other tests: the real `claude` talks to a fake API on 127.0.0.1, with a
fake key and an empty HOME and configuration folder, so no login and no plan use. CI and
scripts/full-build do not run this; run it again after an update of Claude Code.
"""
import base64
import http.client
import http.server
import importlib.machinery
import importlib.util
import json
import os
import re
import select
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import threading
import time
import unittest
import zlib
from unittest import mock

SCRIPT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "llm-bridge")
KEY = "test-key-0123456789-abcdefghijklmnopqrstuvwxyz"
PATH = "/v1/chat/completions"
ERROR_BODY = {"error": {"message": "the bridge could not answer this request"}}
# What the interpreter of the fake or the system adds to its environment by itself.
ADDED_BY_PLATFORM = {"LC_CTYPE", "__CF_USER_TEXT_ENCODING", "__PYVENV_LAUNCHER__"}
WAIT = 20  # only an upper bound for something that must happen; the CI runner is slow
INSTALLED = "--installed-claude"

FAKE = """#!@PYTHON@ -IS
import json, os, signal, sys, time
control = @CONTROL@
with open(control + "/mode.json") as f:
    mode = json.load(f)
if mode.get("ignore_term"):
    signal.signal(signal.SIGTERM, signal.SIG_IGN)
record = {"argv": sys.argv, "env": dict(os.environ), "cwd": os.getcwd(),
          "files": os.listdir("."), "pid": os.getpid(), "children": []}

def save():
    name = "%s/records/%d" % (control, os.getpid())
    with open(name + ".tmp", "w") as f:
        json.dump(record, f)
    os.replace(name + ".tmp", name + ".json")

def read_system():
    with open(sys.argv[sys.argv.index("--system-prompt-file") + 1], "rb") as f:
        record["system"] = f.read().decode("utf-8")

def read_stdin():
    record["stdin"] = sys.stdin.buffer.read().decode("utf-8")

readers = [read_system, read_stdin]
if mode.get("stdin_first"):
    readers.reverse()
for reader in readers:
    if mode.get(reader.__name__, True):
        reader()
save()
for kind, arg in mode["steps"]:
    if kind == "out":
        sys.stdout.write(json.dumps(arg) + "\\n")
        sys.stdout.flush()
    elif kind == "text":
        sys.stdout.write(arg)
        sys.stdout.flush()
    elif kind == "err":
        sys.stderr.write(arg)
        sys.stderr.flush()
    elif kind == "exit":
        os._exit(arg)
    elif kind == "close_stdin":
        os.close(0)
    elif kind == "sleep":
        time.sleep(arg)
    elif kind == "hang":
        time.sleep(60)
    elif kind == "wait":
        while not os.path.exists(control + "/" + arg):
            time.sleep(0.01)
    elif kind == "grandchild":
        import subprocess
        ready = "%s/records/%d.ready" % (control, os.getpid())
        script = arg.get("trap", "") + ': > "$1"; exec sleep 60'
        out = subprocess.DEVNULL if arg.get("quiet") else None
        child = subprocess.Popen(["/bin/sh", "-c", script, "sh", ready], stdout=out)
        while not os.path.exists(ready):
            time.sleep(0.01)
        record["children"].append(child.pid)
        save()
"""

USAGE = {"input_tokens": 2, "cache_creation_input_tokens": 600,
         "cache_read_input_tokens": 50, "output_tokens": 7}


def out(event):
    return ["out", event]


def init(**changes):
    event = {"type": "system", "subtype": "init", "tools": [], "mcp_servers": []}
    event.update(changes)
    return out({k: v for k, v in event.items() if v is not None})


def assistant(model="claude-haiku", error=None):
    event = {"type": "assistant", "message": {"model": model, "content": []}}
    if error:
        event["error"] = error
    return out(event)


def delta(reason="end_turn", usage=USAGE):
    return out({"type": "stream_event", "event": {
        "type": "message_delta", "delta": {"stop_reason": reason}, "usage": usage}})


def rate_limit(status):
    return out({"type": "rate_limit_event", "rate_limit_info": {"status": status}})


def result(text="Hallo", **changes):
    event = {"type": "result", "subtype": "success", "is_error": False, "result": text,
             "stop_reason": "end_turn", "usage": USAGE}
    event.update(changes)
    return out(event)


def answered(text="Hallo"):
    """A good call as the real one streams it: an event comes before init."""
    return [out({"type": "system", "subtype": "ui_invalidate"}), init(), assistant(), delta(),
            rate_limit("allowed"), result(text)]


def failed(error=None, events=(), **changes):
    changes.setdefault("is_error", True)
    changes.setdefault("stop_reason", "stop_sequence")
    return [init(), assistant("<synthetic>", error), *events, result("RESULT-MARK", **changes),
            ["exit", 1]]


def request_body(user="Hello", system="Translate.", model="haiku", **changes):
    body = {"model": model, "max_tokens": 600,
            "messages": [{"role": "system", "content": system},
                         {"role": "user", "content": user}]}
    body.update(changes)
    return {k: v for k, v in body.items() if v is not None}


def image(media_type="image/png", data=b"not really a picture"):
    url = "data:%s;base64,%s" % (media_type, base64.b64encode(data).decode())
    return {"type": "image_url", "image_url": {"url": url}}


def text(value):
    return {"type": "text", "text": value}


def raw_request(body=b"", method="POST", path=PATH, headers=None):
    all_headers = {"Content-Type": "application/json", "Authorization": "Bearer " + KEY,
                   "Content-Length": str(len(body))}
    all_headers.update(headers or {})
    head = ["%s %s HTTP/1.1" % (method, path)]
    head += ["%s: %s" % (k, v) for k, v in all_headers.items() if v is not None]
    return "\r\n".join(head + ["", ""]).encode("latin-1") + body


def encoded(body):
    return body if isinstance(body, bytes) else json.dumps(body).encode()


def parse_response(data):
    if not data:
        raise AssertionError("the connection was closed without an answer")
    head, _, body = data.partition(b"\r\n\r\n")
    lines = head.decode("latin-1").split("\r\n")
    headers = dict(line.split(": ", 1) for line in lines[1:])
    return int(lines[0].split()[1]), headers, body


def read_all(sock):
    data = bytearray()
    while True:
        chunk = sock.recv(65536)
        if not chunk:
            return bytes(data)
        data += chunk


def wait_until(predicate, what):
    end = time.monotonic() + WAIT
    while not predicate():
        if time.monotonic() > end:
            raise AssertionError("never happened: " + what)
        time.sleep(0.01)


def alive(pid):
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    return True


def exited(pid):
    """Ended, reaped or not."""
    state = subprocess.run(["ps", "-o", "stat=", "-p", str(pid)], stdout=subprocess.PIPE).stdout
    return not state.strip() or state.strip().startswith(b"Z")


def free_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def load_bridge():
    sys.dont_write_bytecode = True  # nothing may appear in scripts/
    loader = importlib.machinery.SourceFileLoader("llm_bridge", SCRIPT)
    module = importlib.util.module_from_spec(importlib.util.spec_from_loader(loader.name, loader))
    loader.exec_module(module)
    return module


def setUpModule():
    global BASE, BIN, CONTROL, FAKE_CLAUDE, bridge, saved_environ
    if INSTALLED in sys.argv:
        return  # InstalledClaudeChecks sets up its own
    BASE = os.path.realpath(tempfile.mkdtemp(prefix="test-llm-bridge-"))
    BIN, CONTROL = os.path.join(BASE, "bin"), os.path.join(BASE, "control")
    for folder in (BIN, CONTROL, os.path.join(CONTROL, "records"), os.path.join(BASE, "home")):
        os.mkdir(folder)
    FAKE_CLAUDE = os.path.join(BIN, "claude")
    with open(FAKE_CLAUDE, "w") as f:
        f.write(FAKE.replace("@PYTHON@", sys.executable).replace("@CONTROL@", repr(CONTROL)))
    os.chmod(FAKE_CLAUDE, 0o755)
    saved_environ = dict(os.environ)
    os.environ.clear()
    os.environ.update({"PATH": BIN + ":/usr/bin:/bin", "HOME": os.path.join(BASE, "home")})
    if shutil.which("claude") != FAKE_CLAUDE:
        raise RuntimeError("claude on PATH is not the fake; refusing to run")
    bridge = load_bridge()


def tearDownModule():
    if INSTALLED in sys.argv:
        return
    os.environ.clear()
    os.environ.update(saved_environ)
    shutil.rmtree(BASE, ignore_errors=True)


class BridgeTest(unittest.TestCase):
    """A fresh fake, console, temp folder and shortened times for every test. The end of each
    test checks what every path must leave behind: no child, temp folder or taken place."""

    PARALLEL = 3

    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix="tmp-", dir=BASE)
        self.patch_environ(TMPDIR=self.tmp)
        self.patch(tempfile, tempdir=self.tmp)
        self.patch(bridge, DEADLINE=WAIT, SLOT_WAIT=WAIT, DRAIN_TIME=1.0, EXIT_GRACE=1.0,
                   READ_TIMEOUT=5.0, HEAD_TIME=5.0, BODY_TIME=5.0, LINGER=0.5)
        self.records = os.path.join(CONTROL, "records")
        for name in os.listdir(self.records):
            os.remove(os.path.join(self.records, name))
        if os.path.exists(os.path.join(CONTROL, "release")):
            os.remove(os.path.join(CONTROL, "release"))
        self.fake(answered())
        self.lines = []
        self.apps = []
        self.processes = []
        self.sockets = []

    def tearDown(self):
        for sock in self.sockets:
            sock.close()
        for app, parallel in self.apps:
            if not app.stopping:
                wait_until(lambda: not app.calls, "all calls finished")
                app.stop()
            self.assertEqual({}, app.children, "a child is left in the registry")
            for _ in range(parallel):
                self.assertTrue(app.slots.acquire(blocking=False), "a place was not freed")
        for process in self.processes:
            if process.poll() is None:
                process.kill()
            process.communicate()
        for record in self.calls():
            for pid in [record["pid"], *record["children"]]:
                if alive(pid):
                    wait_until(lambda: not alive(pid), "process %d ended" % pid)
        self.assertEqual([], os.listdir(self.tmp), "a temp folder is left")

    def patch(self, target, **values):
        patcher = mock.patch.multiple(target, **values)
        patcher.start()
        self.addCleanup(patcher.stop)

    def patch_environ(self, **values):
        patcher = mock.patch.dict(os.environ, values)
        patcher.start()
        self.addCleanup(patcher.stop)

    def fake(self, steps, **mode):
        with open(os.path.join(CONTROL, "mode.json"), "w") as f:
            json.dump(dict(mode, steps=steps), f)

    def release(self):
        open(os.path.join(CONTROL, "release"), "w").close()

    def calls(self):
        records = []
        for name in sorted(os.listdir(self.records)):
            if name.endswith(".json"):
                with open(os.path.join(self.records, name)) as f:
                    records.append(json.load(f))
        return records

    def the_call(self):
        records = self.calls()
        self.assertEqual(1, len(records))
        return records[0]

    def start(self, parallel=None):
        parallel = parallel or self.PARALLEL
        self.app = bridge.App(KEY, FAKE_CLAUDE, 0, parallel, self.lines.append)
        self.app.start()
        self.apps.append((self.app, parallel))
        self.port = self.app.server.server_address[1]
        return self.app

    def connect(self, data):
        sock = socket.create_connection(("127.0.0.1", self.port), timeout=WAIT)
        self.sockets.append(sock)
        sock.sendall(data)
        return sock

    def send(self, body=None, **kwargs):
        """Sends a call and returns the socket, for the answer later."""
        return self.connect(raw_request(encoded(body or request_body()), **kwargs))

    def receive(self, sock):
        status, headers, body = parse_response(read_all(sock))
        return status, headers, json.loads(body)

    def post(self, body=None, **kwargs):
        return self.receive(self.send(body, **kwargs))

    def console(self, count=1):
        wait_until(lambda: len(self.lines) >= count, "%d console lines" % count)
        self.assertEqual(count, len(self.lines), self.lines)
        return self.lines[-1]

    def assert_line(self, line, status, reason, model="haiku", tokens="-"):
        self.assertRegex(line, r"^\d\d:\d\d:\d\d model=%s status=%s seconds=\d+\.\d tokens=%s %s$"
                         % (re.escape(model), status, tokens, re.escape(reason)))


class DesignedValuesTest(unittest.TestCase):
    """The other tests shorten the times and pass the port: here nothing is patched."""

    def test_the_times_and_limits(self):
        module = load_bridge()
        expected = {
            "DEADLINE": 55, "SLOT_WAIT": 15, "HEAD_TIME": 10, "BODY_TIME": 10,
            "READ_TIMEOUT": 10, "DRAIN_TIME": 2, "EXIT_GRACE": 1, "LINGER": 1,
            "SHUTDOWN_WAIT": 5, "THINKING_HEADROOM": 4000, "MAX_TOKENS": 32000,
            "MAX_BODY": 8 * 1024 * 1024, "BACKLOG": 64,
        }

        self.assertEqual(expected, {name: getattr(module, name) for name in expected})

    def test_the_default_port_and_places(self):
        module = load_bridge()
        path = os.path.join(BASE, "env-defaults")
        with open(path, "w") as f:
            f.write("LLM_API_KEY=%s\n" % KEY)

        with mock.patch.object(sys, "argv", ["llm-bridge", "--env-file", path]), \
                mock.patch.object(module, "App", side_effect=SystemExit) as app:
            with self.assertRaises(SystemExit):
                module.main()

        self.assertEqual((11500, 3), app.call_args[0][2:4])


class ConversionTest(BridgeTest):

    def test_texts_and_images_reach_claude_in_order_and_the_answer_comes_back(self):
        self.start()
        kinds = ["image/png", "image/jpeg", "image/gif", "image/webp"]
        parts = [text("first")]
        for number, kind in enumerate(kinds):
            parts += [image(kind, kind.encode()), text("after %d" % number)]
        self.fake(answered("Привет"))

        sock = self.send(request_body(parts, system="Переведи.\nКоротко."))
        raw = read_all(sock)

        status, headers, body = parse_response(raw)
        self.assertEqual(200, status)
        self.assertEqual("application/json", headers["Content-Type"])
        self.assertEqual("close", headers["Connection"])
        self.assertIn("Привет".encode("utf-8"), body)
        self.assertEqual(
            {"choices": [{"message": {"role": "assistant", "content": "Привет"},
                          "finish_reason": "stop"}],
             "usage": {"prompt_tokens": 652, "completion_tokens": 7}}, json.loads(body))
        record = self.the_call()
        self.assertEqual("Переведи.\nКоротко.", record["system"])
        self.assertEqual(1, record["stdin"].count("\n"))
        self.assertTrue(record["stdin"].endswith("\n"))
        expected = [text("first")]
        for number, kind in enumerate(kinds):
            data = base64.b64encode(kind.encode()).decode()
            expected.append({"type": "image", "source": {
                "type": "base64", "media_type": kind, "data": data}})
            expected.append(text("after %d" % number))
        expected.append(text("Answer as the system message says."))
        self.assertEqual({"type": "user", "message": {"role": "user", "content": expected}},
                         json.loads(record["stdin"]))
        self.assert_line(self.console(), 200, "ok", tokens="652/7")

    def test_a_string_content_becomes_one_text_part_before_the_fixed_one(self):
        self.start()

        status, _, _ = self.post(request_body("@~/canary.txt"))

        self.assertEqual(200, status)
        content = json.loads(self.the_call()["stdin"])["message"]["content"]
        self.assertEqual([text("@~/canary.txt"), text("Answer as the system message says.")],
                         content)

    def test_an_empty_system_message_is_passed_as_an_empty_file(self):
        self.start()

        self.assertEqual(200, self.post(request_body(system=""))[0])

        self.assertEqual("", self.the_call()["system"])

    def test_the_limits_of_the_rules_are_accepted(self):
        self.start()
        cases = [
            request_body(max_tokens=1),
            request_body(max_tokens=None, max_completion_tokens=32000),
            request_body(model="Claude-sonnet_5.6"),
            request_body(model="a" * 100),
        ]
        for body in cases:
            with self.subTest(body=body):
                self.assertEqual(200, self.post(body)[0])
        self.assertEqual(200, self.post(headers={
            "Content-Type": "Application/JSON; charset=utf-8"})[0])

    def test_a_client_that_expects_100_continue_gets_it(self):
        self.start()
        body = encoded(request_body())
        sock = self.connect(raw_request(body, headers={"Expect": "100-continue"})[:-len(body)])

        self.assertEqual(b"HTTP/1.1 100 Continue\r\n\r\n", sock.recv(100))
        sock.sendall(body)

        self.assertEqual(200, self.receive(sock)[0])


class CommandTest(BridgeTest):

    def test_the_argument_list_is_exactly_the_designed_one(self):
        self.start()

        self.assertEqual(200, self.post(request_body(system="SYSTEM-MARK"))[0])

        argv = self.the_call()["argv"]
        pipe = argv[argv.index("--system-prompt-file") + 1]
        self.assertRegex(pipe, r"^/dev/fd/\d+$")
        self.assertEqual(
            [FAKE_CLAUDE, "-p", "--input-format", "stream-json", "--output-format",
             "stream-json", "--verbose", "--include-partial-messages", "--model", "haiku",
             "--effort", "low", "--system-prompt-file", pipe, "--tools", "",
             "--strict-mcp-config", "--safe-mode", "--setting-sources", "",
             "--disable-slash-commands", "--no-session-persistence", "--permission-mode",
             "dontAsk", "--no-chrome"], argv)
        self.assertNotIn(KEY, " ".join(argv))
        self.assertNotIn("SYSTEM-MARK", " ".join(argv))

    def test_the_environment_is_exactly_the_allow_list_and_the_own_settings(self):
        passed = {name: "/value-of-" + name for name in (
            "USER", "LANG", "CLAUDE_CONFIG_DIR", "HTTPS_PROXY", "HTTP_PROXY", "NO_PROXY",
            "https_proxy", "http_proxy", "no_proxy", "NODE_EXTRA_CA_CERTS")}
        self.patch_environ(**passed)
        self.patch_environ(**{name: "must-not-pass" for name in (
            "ANTHROPIC_API_KEY", "ANTHROPIC_BASE_URL", "ANTHROPIC_AUTH_TOKEN",
            "CLAUDE_CODE_SIMPLE", "CLAUDE_CODE_OAUTH_TOKEN", "CLAUDECODE", "LLM_API_KEY",
            "OTHER")})
        self.start()

        self.assertEqual(200, self.post()[0])

        env = {k: v for k, v in self.the_call()["env"].items() if k not in ADDED_BY_PLATFORM}
        expected = dict(passed, HOME=os.environ["HOME"], PATH=os.environ["PATH"],
                        TMPDIR=self.tmp, CLAUDE_CODE_DISABLE_ATTACHMENTS="1",
                        CLAUDE_CODE_MAX_RETRIES="0",
                        CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC="1", DISABLE_AUTOUPDATER="1",
                        CLAUDE_CODE_MAX_OUTPUT_TOKENS="4600")
        self.assertEqual(expected, env)

    def test_unset_variables_are_not_invented(self):
        self.start()

        self.assertEqual(200, self.post(request_body(max_tokens=None,
                                                     max_completion_tokens=10))[0])

        env = self.the_call()["env"]
        self.assertEqual(
            {"HOME", "PATH", "TMPDIR", "CLAUDE_CODE_DISABLE_ATTACHMENTS",
             "CLAUDE_CODE_MAX_RETRIES", "CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC",
             "DISABLE_AUTOUPDATER", "CLAUDE_CODE_MAX_OUTPUT_TOKENS"},
            set(env) - ADDED_BY_PLATFORM)
        self.assertEqual("4010", env["CLAUDE_CODE_MAX_OUTPUT_TOKENS"])

    def test_each_call_has_a_fresh_empty_folder_that_is_removed(self):
        self.start()

        self.post()
        self.post()

        folders = [record["cwd"] for record in self.calls()]
        self.assertEqual(2, len(set(folders)))
        for record in self.calls():
            self.assertEqual(os.path.realpath(self.tmp), os.path.dirname(record["cwd"]))
            self.assertEqual([], record["files"])
            self.assertFalse(os.path.exists(record["cwd"]))

    def test_no_file_descriptor_is_left_open(self):
        self.start()
        before = len(os.listdir("/dev/fd"))  # no connection yet

        self.post()
        self.post(headers={"Authorization": None})
        self.fake([["exit", 3]])
        self.post()
        self.app.claude = os.path.join(BASE, "no-such-file")
        self.post()  # a failed spawn closes its pipes too

        for sock in self.sockets:
            sock.close()
        wait_until(lambda: len(os.listdir("/dev/fd")) <= before, "descriptors closed")


class RefusalTest(BridgeTest):

    def refused(self, data, status, reason, model="-", half_close=False):
        lines = len(self.lines)
        sock = self.connect(data)
        if half_close:
            sock.shutdown(socket.SHUT_WR)
        got, headers, body = self.receive(sock)
        self.assertEqual(status, got)
        self.assertEqual(ERROR_BODY, body)
        self.assertEqual("application/json", headers["Content-Type"])
        self.assertEqual("close", headers["Connection"])
        self.assert_line(self.console(lines + 1), status, reason, model=model)
        self.assertEqual([], self.calls(), "claude was started")
        return headers

    def test_other_paths_and_methods(self):
        self.start()
        for method, path, status in (
                ("GET", "/SECRET", 404), ("POST", "/v1/models", 404), ("BREW", "/x", 404),
                ("POST", PATH + "?a=1", 404), ("GET", PATH, 405), ("BREW", PATH, 405),
                ("DELETE", PATH, 405), ("OPTIONS", PATH, 405)):
            with self.subTest(method=method, path=path):
                headers = self.refused(raw_request(method=method, path=path), status,
                                       "no such endpoint")
                self.assertEqual("POST" if status == 405 else None, headers.get("Allow"))
                self.assertNotIn("Access-Control-Allow-Origin", headers)

    def test_errors_of_http_server_itself_are_neutral_too(self):
        self.start()
        cases = [
            (b"SECRET\r\n\r\n", 400),
            (b"POST /SECRET HTTP/x.y\r\n\r\n", 400),
            (b"POST /SECRET\r\n\r\n", 400),
            (b"GET /SECRET HTTP/2.0\r\n\r\n", 505),
            (b"GET /" + b"a" * 70000 + b" HTTP/1.1\r\n\r\n", 414),
            (b"GET / HTTP/1.1\r\nX: " + b"a" * 70000 + b"\r\n\r\n", 431),
            (b"GET / HTTP/1.1\r\n" + b"X: 1\r\n" * 101 + b"\r\n", 431),
        ]
        for data, status in cases:
            with self.subTest(data=data[:30]):
                self.refused(data, status, "bad request")
        self.refused(b"GET /SECRET\r\n\r\n", 404, "no such endpoint")  # HTTP/0.9

    def test_a_missing_or_wrong_key_is_401_and_the_body_is_not_awaited(self):
        self.start()
        for value in (None, "", "Bearer " + KEY[:-1], "Bearer " + KEY + "x", KEY,
                      "Basic " + KEY, "Bearer \xff" + KEY):
            with self.subTest(value=value):
                data = raw_request(headers={"Authorization": value, "Content-Length": "100"})
                self.refused(data, 401, "bad key")

    def test_a_refusal_arrives_although_the_body_was_not_read(self):
        self.start()
        data = raw_request(b"x" * 4000000, headers={"Authorization": "Bearer wrong"})

        self.refused(data, 401, "bad key")

    def test_the_headers_of_the_body(self):
        self.start()
        type_reason = "the content type is not application/json"
        cases = [
            ({"Content-Type": None}, 415, type_reason),
            ({"Content-Type": "text/plain"}, 415, type_reason),
            ({"Content-Length": None}, 411, "no Content-Length"),
            ({"Transfer-Encoding": "chunked"}, 411, "Transfer-Encoding is not accepted"),
            ({"Content-Length": "-1"}, 400, "bad Content-Length"),
            ({"Content-Length": "+5"}, 400, "bad Content-Length"),
            ({"Content-Length": "five"}, 400, "bad Content-Length"),
            ({"Content-Length": "5", "content-length": "6"}, 400, "bad Content-Length"),
            ({"Content-Length": str(8 * 1024 * 1024 + 1)}, 413,
             "the body is larger than 8 MB"),
            ({"Content-Length": "9" * 5000}, 413, "the body is larger than 8 MB"),
        ]
        for headers, status, reason in cases:
            with self.subTest(headers=str(headers)[:60]):
                self.refused(raw_request(headers=headers), status, reason)

    def test_a_body_of_the_largest_size_is_accepted(self):
        self.start()
        body = encoded(request_body()).ljust(8 * 1024 * 1024)

        self.assertEqual(200, self.post(body)[0])

    def test_a_short_body_is_400(self):
        self.start()

        self.refused(raw_request(b"{", headers={"Content-Length": "100"}), 400,
                     "the body is shorter than its Content-Length", half_close=True)

    def test_a_silent_body_is_400(self):
        self.patch(bridge, BODY_TIME=0.2)
        self.start()

        self.refused(raw_request(headers={"Content-Length": "100"}), 400,
                     "the body did not arrive in time")

    def test_a_trickling_body_is_400_when_its_whole_time_is_up(self):
        self.patch(bridge, BODY_TIME=0.3)
        self.start()
        sock = self.connect(raw_request(headers={"Content-Length": "1000"}))

        for _ in range(200):
            if select.select([sock], [], [], 0.05)[0]:
                break
            sock.sendall(b" ")
        else:
            self.fail("no answer while the body trickles")

        self.assertEqual(400, self.receive(sock)[0])
        self.assert_line(self.console(), 400, "the body did not arrive in time", model="-")

    def test_a_silent_request_line_is_dropped(self):
        self.patch(bridge, READ_TIMEOUT=0.2)
        self.start()

        self.assertEqual(b"", read_all(self.connect(b"POST /v1/chat")))
        self.assertEqual([], self.lines)

    def test_a_trickling_request_line_or_header_is_dropped_when_their_time_is_up(self):
        self.patch(bridge, HEAD_TIME=0.3)
        self.start()
        for head in (b"POST /v1/", ("POST %s HTTP/1.1\r\nX: " % PATH).encode()):
            with self.subTest(head=head):
                sock = self.connect(head)

                for _ in range(200):  # each byte is well within the time of one read
                    if select.select([sock], [], [], 0.05)[0]:
                        break
                    sock.sendall(b"a")
                else:
                    self.fail("not dropped while it trickles")

                try:
                    self.assertEqual(b"", sock.recv(100))
                except ConnectionResetError:
                    pass  # closed with a byte still unread
        self.assertEqual([], self.lines)

    def test_the_time_of_the_headers_does_not_run_on_into_the_body(self):
        self.patch(bridge, HEAD_TIME=1.0)
        self.start()
        body = encoded(request_body())
        sock = self.connect(raw_request(body, headers={"Expect": "100-continue"})[:-len(body)])
        self.assertEqual(b"HTTP/1.1 100 Continue\r\n\r\n", sock.recv(100))

        time.sleep(1.2)  # past the time of the headers
        sock.sendall(body)

        self.assertEqual(200, self.receive(sock)[0])

    def test_a_length_of_thousands_of_zeros_is_zero(self):
        def limited(value):  # python 3.11 and newer refuse over 4300 digits, zeros included
            if isinstance(value, str) and len(value) > 4300:
                raise ValueError("too many digits")
            return int(value)

        patcher = mock.patch.object(bridge, "int", limited, create=True)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.start()

        self.refused(raw_request(headers={"Content-Length": "0" * 5000}), 400,
                     "the body is not valid JSON")

    def test_a_body_that_is_not_the_one_accepted_shape(self):
        self.start()
        system = {"role": "system", "content": "s"}
        user = {"role": "user", "content": "u"}
        json_reason = "the body is not valid JSON"
        token_reason = "the body needs exactly one of max_tokens and max_completion_tokens"
        field_reason = "the body has a missing or unexpected field"
        limit_reason = "the token limit is not an integer from 1 to 32000"
        messages_reason = "the messages are not one system and one user message"
        content_reason = "the user content is not a string or a list of parts"
        text_reason = "a text is not a string of valid Unicode"
        part_reason = "a content part is not a text or an image_url part"
        image_reason = "an image is not a data: URI of png, jpeg, gif or webp in valid base64"
        url = image()["image_url"]["url"]

        def with_url(value):
            return request_body([{"type": "image_url", "image_url": {"url": value}}])

        cases = [
            (b"{", json_reason),
            (b"\xff\xfe", json_reason),
            (b"[" * 100000, json_reason),
            (b"[1]", token_reason),
            (request_body(max_tokens=None), token_reason),
            (request_body(max_completion_tokens=5), token_reason),
            (request_body(stream=True), field_reason),
            (request_body(temperature=1), field_reason),
            (request_body(model=None), field_reason),
            (request_body(max_tokens=True), limit_reason),
            (request_body(max_tokens=0), limit_reason),
            (request_body(max_tokens=32001), limit_reason),
            (request_body(max_tokens=1.5), limit_reason),
            (request_body(max_tokens="5"), limit_reason),
            (request_body(model=5), "bad model name"),
            (request_body(model=""), "bad model name"),
            (request_body(model="-p"), "bad model name"),
            (request_body(model="--dangerously-skip-permissions"), "bad model name"),
            (request_body(model=".hidden"), "bad model name"),
            (request_body(model="a b"), "bad model name"),
            (request_body(model="haiku\n"), "bad model name"),
            (request_body(model="a" * 101), "bad model name"),
            (request_body(messages=[user]), messages_reason),
            (request_body(messages=[system, user, user]), messages_reason),
            (request_body(messages=[user, system]), messages_reason),
            (request_body(messages=[system, system]), messages_reason),
            (request_body(messages=[system, dict(user, name="n")]), messages_reason),
            (request_body(messages="su"), messages_reason),
            (request_body(system=["s"]), text_reason),
            (request_body(system="\ud800"), text_reason),
            (request_body("\udfff"), text_reason),
            (request_body([text(5)]), text_reason),
            (request_body([]), content_reason),
            (request_body(5), content_reason),
            (request_body(["plain"]), part_reason),
            (request_body([dict(text("t"), extra=1)]), part_reason),
            (request_body([{"type": "input_audio", "input_audio": {}}]), part_reason),
            (request_body([{"type": "text", "image_url": {"url": url}}]), part_reason),
            (request_body([dict(image(), detail="low")]), part_reason),
            (with_url("http://127.0.0.1:1/a.png"), image_reason),
            (with_url("https://example.org/a.png"), image_reason),
            (with_url("file:///etc/passwd"), image_reason),
            (request_body([image("image/svg+xml")]), image_reason),
            (request_body([image("application/pdf")]), image_reason),
            (with_url("data:image/png;base64,"), image_reason),
            (with_url("data:image/png;base64,@@@@"), image_reason),
            (with_url("data:image/png;base64,abcde"), image_reason),
            (with_url("data:image/png;base64,YQ==YQ=="), image_reason),
            (with_url("data:image/png,abcd"), image_reason),
            (with_url(5), image_reason),
            (request_body([{"type": "image_url",
                            "image_url": {"url": url, "detail": "low"}}]), image_reason),
        ]
        for body, reason in cases:
            with self.subTest(body=str(body)[:120]):
                self.refused(raw_request(encoded(body)), 400, reason)


class IsolationTest(BridgeTest):

    def assert_stopped(self, steps):
        self.patch(bridge, DEADLINE=3.0)  # a child that is not stopped ends as a 504
        self.start()
        self.fake(steps + [["hang", 0]])

        status, _, body = self.post()

        self.assertEqual((502, ERROR_BODY), (status, body))
        self.assert_line(self.console(), 502, "isolation check failed")

    def test_a_tool_in_init(self):
        self.assert_stopped([init(tools=["Bash"])])

    def test_an_mcp_server_in_init(self):
        self.assert_stopped([init(mcp_servers=[{"name": "x"}])])

    def test_no_tools_field_in_init(self):
        self.assert_stopped([init(tools=None)])

    def test_no_mcp_servers_field_in_init(self):
        self.assert_stopped([init(mcp_servers=None)])

    def test_a_tool_use_stop(self):
        self.assert_stopped([init(), delta("tool_use")])

    def test_a_tool_use_stop_in_the_result(self):
        self.assert_stopped([init(), assistant(), result(stop_reason="tool_use")])

    def test_a_result_without_init(self):
        self.assert_stopped([assistant(), delta(), result()])

    def test_a_cut_answer_without_init(self):
        self.assert_stopped([delta("max_tokens")])

    def test_a_tool_after_a_broken_line_is_still_seen(self):
        self.assert_stopped([init(), ["text", "{\n"], init(tools=["Bash"])])

    def test_a_broken_line_before_init_stops_the_child_at_once(self):
        # A child that got time to exit would leave the client without an answer.
        self.patch(bridge, EXIT_GRACE=3 * WAIT, DEADLINE=3 * WAIT)
        self.start()
        self.fake([["text", "{\n"], ["hang", 0]])

        self.assertEqual(502, self.post()[0])

        self.assert_line(self.console(), 502, "unreadable answer of claude, exit code -15; "
                                              "run `claude -p hi` by hand")


class CutTest(BridgeTest):

    def setUp(self):
        super().setUp()
        self.patch(bridge, DEADLINE=3.0)  # a child that is not stopped ends as a 504

    def assert_cut(self):
        status, _, body = self.post()
        self.assertEqual(200, status)
        self.assertEqual(
            {"choices": [{"message": {"role": "assistant", "content": ""},
                          "finish_reason": "length"}],
             "usage": {"prompt_tokens": 652, "completion_tokens": 7}}, body)
        self.assert_line(self.console(), 200, "cut at the output limit", tokens="652/7")

    def test_the_first_max_tokens_stop_stops_the_child(self):
        self.start()
        self.fake([init(), assistant(), delta("max_tokens"), ["hang", 0]])

        self.assert_cut()

    def test_a_result_that_says_max_tokens_is_cut_too(self):
        self.start()
        self.fake([init(), assistant(), result("half an ans", stop_reason="max_tokens")])

        self.assert_cut()


class FailureTest(BridgeTest):

    def test_each_failure_has_its_status_and_console_line(self):
        unreadable = "unreadable answer of claude, exit code %s; run `claude -p hi` by hand"
        login = "Claude Code is not logged in"
        limit = "plan limit used up"
        no_model = [init(), assistant("<synthetic>"), result(), ["exit", 0]]
        cases = [
            (failed(api_error_status=404), 404, "unknown model"),
            (failed("model_not_found"), 404, "unknown model"),
            (failed(api_error_status=429), 429, limit),
            (failed("rate_limit"), 429, limit),
            (failed(events=[rate_limit("rejected")]), 429, limit),
            (failed(api_error="no_credential"), 502, login),
            (failed("authentication_failed"), 502, login),
            (failed(stop_reason="refusal"), 502, "refused"),
            ([init(), assistant(), delta("refusal"), result(stop_reason=None)], 502, "refused"),
            ([init(), assistant(), result(stop_reason="refusal")], 502, "refused"),
            (failed("server_error"), 502, "claude failed, exit code 1, error server_error"),
            (failed(api_error="max_output_tokens"), 502,
             "claude failed, exit code 1, error max_output_tokens"),
            (failed("No: SECRET"), 502, "claude failed, exit code 1"),
            (failed("a" * 41), 502, "claude failed, exit code 1"),
            # the exit code is the child's own, although it takes a moment to end
            (failed("overloaded")[:-1] + [["sleep", 0.2], ["exit", 1]], 502,
             "claude failed, exit code 1, error overloaded"),
            ([["err", "STDERR-MARK"], ["exit", 3]], 502, unreadable % 3),
            # nothing after a broken line counts
            ([init(), assistant(), delta(), ["text", "{\n"], result(), ["exit", 0]], 502,
             unreadable % 0),
            ([init()], 502, unreadable % 0),
            # before init the child is stopped at once, so the exit code is the signal's
            ([["text", "not json\n"], ["hang", 0]], 502, unreadable % -15),
            ([init(), ["text", "[1]\n"], ["exit", 2]], 502, unreadable % 2),
            ([init(), assistant(), result(usage=None), ["exit", 0]], 502, unreadable % 0),
            ([init(), assistant(), result(usage=dict(USAGE, output_tokens=-1)), ["exit", 0]],
             502, unreadable % 0),
            ([init(), assistant(), result(usage=dict(USAGE, input_tokens="2")), ["exit", 0]],
             502, unreadable % 0),
            ([init(), assistant(), result(5), ["exit", 0]], 502, unreadable % 0),
            ([init(), delta("max_tokens", usage={}), ["exit", 0]], 502, unreadable % 0),
            (no_model, 502, "unexpected end"),
            ([init(), assistant(), result(stop_reason="stop_sequence")], 502, "unexpected end"),
            ([init(), assistant(), result(stop_reason=None)], 502, "unexpected end"),
        ]
        self.start()
        for number, (steps, status, reason) in enumerate(cases, 1):
            with self.subTest(number=number, reason=reason):
                self.fake(steps)
                got, headers, body = self.post()
                self.assertEqual((status, ERROR_BODY), (got, body))
                self.assertEqual("application/json", headers["Content-Type"])
                self.assertEqual("close", headers["Connection"])
                self.assert_line(self.console(number), status, reason)

    def test_what_still_is_a_good_answer(self):
        self.start()
        cases = [
            # a rejected rate_limit_event matters only on a failed call
            [init(), assistant(), delta(), rate_limit("rejected"), result()],
            # the stop reason of the stream counts when the result has none
            [init(), assistant(), delta(), result(stop_reason=None)],
            # a last line without a newline
            [init(), assistant(), ["text", "\n" + json.dumps(result()[1])], ["exit", 0]],
        ]
        for steps in cases:
            with self.subTest(steps=str(steps)[-80:]):
                self.fake(steps)
                status, _, body = self.post()
                self.assertEqual((200, "Hallo"),
                                 (status, body["choices"][0]["message"]["content"]))

    def test_an_unexpected_exception_is_500_with_its_class_only(self):
        self.start(parallel=1)
        self.app.claude = os.path.join(BASE, "SECRET-no-such-file")

        status, _, body = self.post()

        self.assertEqual((500, ERROR_BODY), (status, body))
        self.assert_line(self.console(), 500, "FileNotFoundError")


class ServerErrorTest(BridgeTest):

    def test_an_error_outside_the_call_prints_its_class_only(self):
        self.patch(bridge.Handler, parse_request=mock.Mock(side_effect=ValueError("SECRET")))
        self.start()

        self.assertEqual(b"", read_all(self.connect(b"GET / HTTP/1.1\r\n\r\n")))

        self.assertRegex(self.console(), r"^\d\d:\d\d:\d\d model=- status=- seconds=0\.0 "
                                         r"tokens=- ValueError$")


class BlockedPipeTest(BridgeTest):
    """More than a pipe buffer holds, both ways."""

    BIG = "x" * (1024 * 1024)

    def assert_times_out(self, body, **mode):
        self.patch(bridge, DEADLINE=1.0)
        self.start(parallel=1)
        self.fake([["hang", 0]], **mode)

        status, _, _ = self.post(body)

        self.assertEqual(504, status)
        self.assert_line(self.console(), 504, "timed out")

    def test_a_child_that_never_reads_stdin(self):
        self.assert_times_out(request_body(self.BIG), read_stdin=False)

    def test_a_child_that_never_reads_the_system_message(self):
        self.assert_times_out(request_body(system=self.BIG), read_system=False)

    def test_both_inputs_are_written_whichever_the_child_reads_first(self):
        self.patch(bridge, DEADLINE=5.0)
        self.start()
        for stdin_first in (False, True):
            with self.subTest(stdin_first=stdin_first):
                self.fake(answered(), stdin_first=stdin_first)
                self.assertEqual(200, self.post(request_body(self.BIG, system=self.BIG))[0])
        for record in self.calls():
            self.assertEqual(self.BIG, record["system"])
            self.assertIn(self.BIG, record["stdin"])

    def test_a_broken_pipe_is_not_an_error(self):
        self.start()
        self.fake([["close_stdin", 0], ["sleep", 0.3], *answered()],
                  read_stdin=False)

        self.assertEqual(200, self.post(request_body(self.BIG))[0])


class StopTest(BridgeTest):

    def test_deadline(self):
        self.patch(bridge, DEADLINE=0.5)
        self.start(parallel=1)
        self.fake([init(), ["hang", 0]])

        status, _, body = self.post()

        self.assertEqual((504, ERROR_BODY), (status, body))
        self.assert_line(self.console(), 504, "timed out")

    def test_a_child_that_ignores_sigterm_is_killed(self):
        self.patch(bridge, DEADLINE=1.0, DRAIN_TIME=0.2)
        self.start()
        self.fake([["hang", 0]], ignore_term=True)

        self.assertEqual(504, self.post()[0])

        self.assertFalse(alive(self.the_call()["pid"]))

    def test_a_grandchild_that_holds_stdout_does_not_outlive_the_call(self):
        self.start()
        self.fake([["grandchild", {}], *answered(), ["exit", 0]])

        self.assertEqual(200, self.post()[0])

        child = self.the_call()["children"][0]
        wait_until(lambda: not alive(child), "the grandchild ended")

    def test_a_grandchild_that_ignores_sigterm_is_killed(self):
        self.patch(bridge, DRAIN_TIME=0.2)
        for quiet in (False, True):
            with self.subTest(holds_stdout=not quiet):
                self.start()
                self.fake([["grandchild", {"trap": "trap '' TERM; ", "quiet": quiet}],
                           *answered()])

                self.assertEqual(200, self.post()[0])

                child = self.calls()[-1]["children"][0]
                wait_until(lambda: not alive(child), "the grandchild ended")

    def test_the_group_gets_sigterm_before_sigkill_and_both_before_the_reap(self):
        real, seen = bridge.signal_group, []

        def recording(proc, sig):
            seen.append((sig, proc.returncode))
            real(proc, sig)

        self.patch(bridge, signal_group=recording)
        self.start()

        self.assertEqual(200, self.post()[0])

        self.assertEqual([(signal.SIGTERM, None), (signal.SIGKILL, None)], seen)

    def test_the_child_gets_time_to_end_after_sigterm(self):
        marker = os.path.join(CONTROL, "ended-%d" % time.monotonic_ns())
        self.start()
        trap = "trap 'sleep 0.2; : > %s; exit' TERM; " % marker
        # `wait` lets the shell run the trap at once.
        self.fake([["grandchild", {"trap": trap + 'sleep 60 & : > "$1"; wait; '}], *answered()])

        self.assertEqual(200, self.post()[0])

        self.assertTrue(os.path.exists(marker))

    def test_what_the_child_writes_while_stopping_is_read(self):
        marker = os.path.join(CONTROL, "written-%d" % time.monotonic_ns())
        self.patch(bridge, DRAIN_TIME=5.0)
        self.start()
        # More than a pipe buffer holds: unread, the grandchild stays in the write.
        trap = "trap 'head -c 1000000 /dev/zero; : > %s; exit' TERM; " % marker
        self.fake([["grandchild", {"trap": trap + 'sleep 60 & : > "$1"; wait; '}], *answered()])

        self.assertEqual(200, self.post()[0])

        self.assertTrue(os.path.exists(marker), "the write did not end")

    def test_a_child_that_has_exited_but_is_not_reaped(self):
        """On macOS `killpg` then raises PermissionError."""
        real = bridge.signal_group

        def after_exit(proc, sig):
            wait_until(lambda: exited(proc.pid), "a zombie")  # not reaped before this returns
            real(proc, sig)

        self.patch(bridge, signal_group=after_exit)
        self.start()
        self.fake([*answered(), ["exit", 0]])

        self.assertEqual(200, self.post()[0])

    def test_a_group_that_is_gone_is_not_an_error(self):
        for error in (ProcessLookupError, PermissionError):
            with self.subTest(error=error.__name__):
                with mock.patch.object(bridge.os, "killpg", side_effect=error):
                    bridge.signal_group(mock.Mock(pid=1), signal.SIGTERM)


class DisconnectTest(BridgeTest):

    def assert_gone(self, line):
        self.assert_line(line, "-", "client closed the connection")

    def test_while_the_child_runs(self):
        for half in (False, True):
            with self.subTest(half_close=half):
                self.start(parallel=1)
                self.fake([["hang", 0]])
                before, lines = len(self.calls()), len(self.lines)
                sock = self.send()
                wait_until(lambda: len(self.calls()) > before, "the child started")

                if half:
                    sock.shutdown(socket.SHUT_WR)
                    self.assertEqual(b"", read_all(sock))
                else:
                    sock.close()

                self.assert_gone(self.console(lines + 1))
                wait_until(lambda: not self.app.children, "the child was stopped")

    def test_while_waiting_for_a_place(self):
        self.start(parallel=1)
        self.fake([["wait", "release"], *answered()])
        holder = self.send()
        wait_until(lambda: len(self.calls()) == 1, "the first child started")
        waiter = self.send()
        wait_until(lambda: self.app.waiting == 1, "the second call waits")

        waiter.close()

        self.assert_gone(self.console())
        self.release()
        self.assertEqual(200, self.receive(holder)[0])
        self.assertEqual(1, len(self.calls()))

    def test_bytes_after_the_body_are_not_a_disconnect(self):
        self.start()
        self.fake([["wait", "release"], *answered()])
        sock = self.send()
        wait_until(lambda: len(self.calls()) == 1, "the child started")

        sock.sendall(b"GET / HTTP/1.1\r\n\r\n")
        time.sleep(0.2)  # for the bytes to be seen while the child still runs
        self.release()

        self.assertEqual(200, self.receive(sock)[0])

    def test_a_close_after_extra_bytes_is_still_seen(self):
        self.start()
        self.fake([["hang", 0]])
        sock = self.send()
        wait_until(lambda: len(self.calls()) == 1, "the child started")

        sock.sendall(b"more")
        sock.close()

        self.assert_gone(self.console())


class ParallelTest(BridgeTest):

    def test_no_more_children_than_places(self):
        self.start(parallel=2)
        self.fake([["wait", "release"], *answered()])
        socks = [self.send() for _ in range(3)]
        wait_until(lambda: len(self.calls()) == 2 and self.app.waiting == 1,
                   "two run and one waits")
        time.sleep(0.3)  # a third child would have recorded itself by now
        self.assertEqual(2, len(self.calls()))

        self.release()

        self.assertEqual([200, 200, 200], [self.receive(sock)[0] for sock in socks])
        self.assertEqual(3, len(self.calls()))

    def test_the_wait_for_a_place_is_bounded(self):
        self.patch(bridge, SLOT_WAIT=0.3)
        self.start(parallel=1)
        self.fake([["wait", "release"], *answered()])
        holder = self.send()
        wait_until(lambda: len(self.calls()) == 1, "the first child started")

        status, headers, body = self.post()

        self.assertEqual((503, ERROR_BODY), (status, body))
        self.assertRegex(headers["Retry-After"], r"^\d+$")
        self.assert_line(self.console(), 503, "busy")
        self.release()
        self.assertEqual(200, self.receive(holder)[0])
        self.assertEqual(1, len(self.calls()))

    def test_the_wait_is_part_of_the_deadline(self):
        self.start(parallel=1)
        left = []
        converse = self.app.converse

        def recording(proc, client, deadline, inputs):
            left.append(deadline - time.monotonic())
            return converse(proc, client, deadline, inputs)

        self.app.converse = recording
        self.fake([["wait", "release"], *answered()])
        holder = self.send()
        wait_until(lambda: len(self.calls()) == 1, "the first child started")
        waiter = self.send()
        wait_until(lambda: self.app.waiting == 1, "the second call waits")
        time.sleep(0.5)

        self.release()

        self.assertEqual(200, self.receive(holder)[0])
        self.assertEqual(200, self.receive(waiter)[0])
        self.assertLess(left[1], bridge.DEADLINE - 0.5)


class ShutdownTest(BridgeTest):

    def test_running_and_waiting_calls_get_503_and_nothing_is_left(self):
        real, answered_first = bridge.drain, threading.Event()

        def held(pipe, seconds):
            answered_first.wait(3)  # the running call keeps its place for now
            real(pipe, seconds)

        self.patch(bridge, DRAIN_TIME=0.2, drain=held)
        self.start(parallel=1)
        self.fake([["grandchild", {"trap": "trap '' TERM; "}], ["hang", 0]])
        running = self.send()
        wait_until(lambda: self.calls() and self.calls()[0]["children"], "the child runs")
        waiting = self.send()
        wait_until(lambda: self.app.waiting == 1, "the second call waits")

        stopper = threading.Thread(target=self.app.stop)
        stopper.start()
        status, _, body = self.receive(waiting)
        self.assertEqual((503, ERROR_BODY), (status, body))
        self.assertEqual(1, len(self.app.children), "the waiting call waited for a place")
        answered_first.set()
        stopper.join(WAIT)

        # Already at the return of stop(): no child, no folder.
        self.assertEqual({}, self.app.children)
        self.assertEqual([], os.listdir(self.tmp))
        status, _, body = self.receive(running)
        self.assertEqual((503, ERROR_BODY), (status, body))
        wait_until(lambda: len(self.lines) == 2, "two console lines")
        for line in self.lines:
            self.assert_line(line, 503, "bridge stopped")
        record = self.the_call()
        for pid in [record["pid"], *record["children"]]:
            wait_until(lambda: not alive(pid), "process %d ended" % pid)

    def held(self, target, name):
        """Makes `target.name` wait. Returns the events "it is waiting" and "go on"."""
        real = getattr(target, name)
        entered, release = threading.Event(), threading.Event()

        def waiting(*args):
            entered.set()
            release.wait(WAIT)
            return real(*args)

        self.patch(target, **{name: waiting})
        self.addCleanup(release.set)
        return entered, release

    def test_a_call_still_open_after_the_wait_loses_its_child_and_folder(self):
        draining, release = self.held(bridge, "drain")
        self.patch(bridge, SHUTDOWN_WAIT=0.2)
        self.start()
        self.fake([["hang", 0]], ignore_term=True)
        sock = self.send()
        wait_until(lambda: len(self.calls()) == 1, "the child started")

        self.app.stop()

        try:
            self.assertTrue(draining.is_set(), "the call was not held")
            self.assertEqual([], os.listdir(self.tmp))
            pid = self.the_call()["pid"]
            wait_until(lambda: exited(pid), "the child was killed")
        finally:
            release.set()
        self.assertEqual(503, self.receive(sock)[0])
        wait_until(lambda: not self.app.calls, "the call finished")

    def test_stop_returns_only_after_the_answer_is_sent(self):
        answering, release = self.held(bridge.Handler, "answer")
        self.patch(bridge, SHUTDOWN_WAIT=WAIT)
        self.start()
        sock = self.send()
        self.assertTrue(answering.wait(WAIT), "no answer to send")
        stopper = threading.Thread(target=self.app.stop)
        stopper.start()

        stopper.join(0.5)  # a stop() that does not wait for the answer is over by now

        self.assertTrue(stopper.is_alive(), "stop() did not wait for the answer")
        release.set()
        stopper.join(WAIT)
        self.assertFalse(stopper.is_alive())
        self.assertEqual(200, self.receive(sock)[0])

    def test_a_call_that_ends_during_the_shutdown_is_503(self):
        draining, release = self.held(bridge, "drain")
        self.start()
        sock = self.send()
        self.assertTrue(draining.wait(WAIT), "the answer of claude was not read")
        stopper = threading.Thread(target=self.app.stop)
        stopper.start()
        wait_until(lambda: self.app.stopping, "the shutdown began")

        release.set()

        status, _, body = self.receive(sock)
        self.assertEqual((503, ERROR_BODY), (status, body))
        stopper.join(WAIT)
        self.assert_line(self.console(), 503, "bridge stopped")

    def test_nothing_is_spawned_once_the_shutdown_began(self):
        self.start()
        self.app.stopping = True
        self.addCleanup(self.app.server.server_close)
        self.addCleanup(self.app.server.shutdown)

        with self.assertRaises(bridge.Refused) as refused:
            self.app.spawn("haiku", 10, self.tmp)

        self.assertEqual(503, refused.exception.status)
        self.assertEqual({}, self.app.children)
        self.assertEqual([], self.calls())


class ProcessTest(BridgeTest):
    """The script itself, started as a developer starts it."""

    def env_file(self, content, name="env"):
        path = os.path.join(BASE, name)
        with open(path, "w") as f:
            f.write(content)
        return path

    def run_bridge(self, *args, script=SCRIPT, **env):
        process = subprocess.Popen(
            [sys.executable, "-I", script, *args], stdout=subprocess.PIPE,
            stderr=subprocess.PIPE, env=dict(os.environ, **env), cwd=BASE)
        self.processes.append(process)
        return process

    def serve(self, **kwargs):
        self.port = free_port()
        args = ["--port", str(self.port)]
        if "script" not in kwargs:
            args += ["--env-file", self.env_file("LLM_API_KEY=%s\n" % KEY)]
        process = self.run_bridge(*args, **kwargs)
        self.assertTrue(select.select([process.stdout], [], [], WAIT)[0], "no start line")
        first = process.stdout.readline().decode()
        self.assertEqual("llm-bridge listens on 127.0.0.1:%d, 3 calls at a time\n" % self.port,
                         first, first or process.stderr.read())
        return process

    def assert_no_start(self, process, message):
        output, error = process.communicate(timeout=WAIT)
        self.assertEqual(1, process.returncode, error)
        self.assertEqual(b"", output)
        self.assertIn(message, error.decode())
        self.assertNotIn(b"Traceback", error)
        return error.decode()

    def test_the_script_is_executable(self):
        self.assertTrue(os.access(SCRIPT, os.X_OK))

    def test_it_listens_on_the_loopback_address_only(self):
        self.start()

        self.assertEqual("127.0.0.1", self.app.server.socket.getsockname()[0])
        self.assertEqual(64, self.app.server.request_queue_size)

    def test_a_bad_key_means_no_start_and_the_value_is_not_printed(self):
        good = "a" * 32
        cases = [
            "", "OTHER=1\n", "LLM_API_KEY=\n", "LLM_API_KEY=" + "S" * 31 + "\n",
            'LLM_API_KEY="' + "S" * 40 + '"\n', "LLM_API_KEY=" + "S" * 32 + " tail\n",
            "#LLM_API_KEY=" + good + "\n", "LLM_API_KEY=%s\nLLM_API_KEY=SECRET\n" % good,
        ]
        for content in cases:
            with self.subTest(content=content):
                with self.assertRaises(SystemExit) as stopped:
                    bridge.read_key(self.env_file(content))
                message = str(stopped.exception)
                self.assertIn("at least 32 characters", message)
                self.assertNotIn("SSSS", message)
                self.assertNotIn("SECRET", message)

    def test_the_last_key_line_counts_and_spaces_are_stripped(self):
        value = "A0._~+/=-" + "z" * 23

        path = self.env_file("LLM_API_KEY=old\nX=1\nLLM_API_KEY=  %s \r\n" % value)

        self.assertEqual(value, bridge.read_key(path))

    def test_the_script_does_not_start_without_a_key(self):
        path = self.env_file("LLM_API_KEY=SECRET\n")

        port = str(free_port())
        error = self.assert_no_start(self.run_bridge("--env-file", path, "--port", port),
                                     "at least 32 characters")

        self.assertNotIn("SECRET", error)
        self.assert_no_start(
            self.run_bridge("--env-file", os.path.join(BASE, "none"), "--port", port),
                             "cannot read the env file")

    def test_the_script_does_not_start_without_claude(self):
        path = self.env_file("LLM_API_KEY=%s\n" % KEY)

        self.assert_no_start(
            self.run_bridge("--env-file", path, "--port", str(free_port()), PATH=self.tmp),
                             "claude is not on PATH")

    def test_options_out_of_range_are_refused(self):
        cases = (["--parallel", "0"], ["--parallel", "11"], ["--port", "0"],
                 ["--port", "65536"], ["--host", "0.0.0.0"])
        processes = [self.run_bridge(*args) for args in cases]  # side by side, to be quick
        for args, process in zip(cases, processes):
            with self.subTest(args=args):
                _, error = process.communicate(timeout=WAIT)
                self.assertEqual(2, process.returncode, error)

    def test_a_port_in_use(self):
        path = self.env_file("LLM_API_KEY=%s\n" % KEY)
        with socket.socket() as other:
            other.bind(("127.0.0.1", 0))
            other.listen()

            self.assert_no_start(
                self.run_bridge("--env-file", path, "--port", str(other.getsockname()[1])),
                "is in use; another bridge probably runs")

    def test_the_default_env_file_is_the_one_of_the_checkout_that_holds_the_script(self):
        checkout = tempfile.mkdtemp(prefix="checkout-", dir=BASE)
        os.mkdir(os.path.join(checkout, "scripts"))
        script = shutil.copy(SCRIPT, os.path.join(checkout, "scripts", "llm-bridge"))
        with open(os.path.join(checkout, ".env"), "w") as f:
            f.write("LLM_API_KEY=%s\n" % KEY)
        self.serve(script=script)

        self.assertEqual(200, self.post()[0])

    def test_the_console_has_no_content_key_or_stderr(self):
        process = self.serve()
        picture = image(data=b"IMAGE-MARK")
        body = request_body([text("TEXT-MARK"), picture], system="SYSTEM-MARK")
        self.fake([["err", "STDERR-MARK\n"], *answered("ANSWER-MARK")])
        self.assertEqual(200, self.post(body)[0])
        self.fake([["err", "STDERR-MARK\n"], *failed("Error: STDERR-MARK")])
        self.assertEqual(502, self.post(body)[0])
        self.fake([["text", "STDERR-MARK not json\n"]])
        self.assertEqual(502, self.post(body)[0])
        self.assertEqual(401, self.post(body, headers={"Authorization": "Bearer HEADER-MARK"})[0])
        self.assertEqual(404, self.post(body, path="/PATH-MARK")[0])
        self.assertEqual(400, self.receive(self.connect(b"LINE-MARK\r\n\r\n"))[0])
        self.assertEqual(400, self.post(request_body(model="-MODEL-MARK"))[0])

        process.send_signal(signal.SIGTERM)
        output, error = process.communicate(timeout=WAIT)

        self.assertEqual(b"", error)
        self.assertEqual(7, len(output.splitlines()), output)
        for mark in (b"MARK", KEY.encode(), base64.b64encode(b"IMAGE-MARK")):
            self.assertNotIn(mark, output)

    def test_each_signal_stops_the_bridge_and_its_children(self):
        for sig in (signal.SIGINT, signal.SIGTERM, signal.SIGHUP):
            with self.subTest(signal=sig.name):
                process = self.serve()
                marker = os.path.join(CONTROL, "term-%d" % time.monotonic_ns())
                # For SIGTERM the grandchild stays after SIGTERM, so that the cleanup lasts.
                trap = ("trap ': > %s' TERM; sleep 60 & : > \"$1\"; wait; " % marker
                        if sig == signal.SIGTERM else "")
                self.fake([["grandchild", {"trap": trap}], ["hang", 0]])
                before = len(self.calls())
                sock = self.send()
                wait_until(lambda: len(self.calls()) > before
                           and all(r["children"] for r in self.calls()), "the child runs")

                process.send_signal(sig)
                if trap:
                    wait_until(lambda: os.path.exists(marker), "the cleanup began")
                    process.send_signal(sig)  # a second one does not cut the cleanup short

                self.assertEqual(503, self.receive(sock)[0])
                output, error = process.communicate(timeout=WAIT)
                self.assertEqual((0, b""), (process.returncode, error))
                self.assertIn(b"status=503", output)
                self.assertEqual([], os.listdir(self.tmp))
                for pid in self.calls()[-1]["children"]:
                    wait_until(lambda: not alive(pid), "the grandchild ended")


# The check of the installed claude, run only with --installed-claude.

FAKE_API_KEY = "sk-ant-fake-key-of-the-installed-claude-check"
CANARY = "The purple heron counts seven invented lanterns"
REPLY = "A reply of the fake API"
MANAGED_SETTINGS = ("/Library/Application Support/ClaudeCode/managed-settings.json",
                    "/Library/Application Support/ClaudeCode/managed-settings.d",
                    "/Library/Managed Preferences/com.anthropic.claudecode.plist",
                    "/etc/claude-code/managed-settings.json",
                    "/etc/claude-code/managed-settings.d")

# Stands first on the bridge's PATH and becomes the real claude, always against the fake API.
# mode.json switches a barrier against `@path` off.
WRAPPER = """#!@PYTHON@ -IS
import json, os, sys
with open(@MODE@) as f:
    mode = json.load(f)
env = {k: v for k, v in os.environ.items() if not k.lower().endswith("_proxy")}
env.update(@ENV@)
if not mode["variable"]:
    env.pop("CLAUDE_CODE_DISABLE_ATTACHMENTS", None)
if not mode["last_part"]:
    message = json.loads(sys.stdin.buffer.readline())
    content = message["message"]["content"]
    if content[-1] == {"type": "text", "text": @LAST_PART@}:
        content.pop()
    data = (json.dumps(message) + "\\n").encode("ascii")
    if len(data) > 8000:  # it has to fit into the pipe buffer
        sys.exit("the message is too long for this wrapper")
    read_end, write_end = os.pipe()
    os.write(write_end, data)
    os.close(write_end)
    os.dup2(read_end, 0)
    os.close(read_end)
os.execve(@CLAUDE@, [@CLAUDE@] + sys.argv[1:], env)
"""


def sse(events):
    return "".join("event: %s\ndata: %s\n\n" % (e["type"], json.dumps(e)) for e in events).encode()


class FakeApi(http.server.BaseHTTPRequestHandler):
    """Records every request and answers a model call with REPLY."""

    def log_message(self, *args):
        pass

    def reply(self, content_type, body):
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Connection", "close")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def do_GET(self):
        self.server.requests.append((self.command, self.path, self.headers, b""))
        self.reply("application/json", b"{}")

    do_HEAD = do_GET

    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        self.server.requests.append((self.command, self.path, self.headers, body))
        if self.path.split("?")[0] != "/v1/messages":
            self.reply("application/json", b'{"input_tokens": 1}')
            return
        model = json.loads(body)["model"]
        usage = {"input_tokens": 11, "output_tokens": 5}
        self.reply("text/event-stream", sse([
            {"type": "message_start", "message": {
                "id": "msg_fake", "type": "message", "role": "assistant", "model": model,
                "content": [], "stop_reason": None, "stop_sequence": None, "usage": usage}},
            {"type": "content_block_start", "index": 0,
             "content_block": {"type": "text", "text": ""}},
            {"type": "content_block_delta", "index": 0,
             "delta": {"type": "text_delta", "text": REPLY}},
            {"type": "content_block_stop", "index": 0},
            {"type": "message_delta", "delta": {"stop_reason": "end_turn", "stop_sequence": None},
             "usage": usage},
            {"type": "message_stop"},
        ]))


def strings_of(value):
    if isinstance(value, str):
        yield value
    elif isinstance(value, dict):
        for item in value.values():
            yield from strings_of(item)
    elif isinstance(value, list):
        for item in value:
            yield from strings_of(item)


def tiny_png():
    def chunk(kind, data):
        return (len(data).to_bytes(4, "big") + kind + data
                + zlib.crc32(kind + data).to_bytes(4, "big"))

    header = (8).to_bytes(4, "big") * 2 + bytes([8, 0, 0, 0, 0])  # 8 x 8, grey
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header)
            + chunk(b"IDAT", zlib.compress((b"\0" + b"\x80" * 8) * 8)) + chunk(b"IEND", b""))


class InstalledClaudeChecks:
    """Made a TestCase only for --installed-claude, so the default run does not collect it."""

    @classmethod
    def setUpClass(cls):
        real = shutil.which("claude")
        if real is None:
            raise RuntimeError("claude is not on PATH")
        # Managed settings apply in spite of the flags and could send the calls elsewhere.
        if any(os.path.exists(path) for path in MANAGED_SETTINGS):
            raise RuntimeError("this machine has managed settings of Claude Code; not running")
        base = os.path.realpath(tempfile.mkdtemp(prefix="test-llm-bridge-installed-"))
        cls.addClassCleanup(shutil.rmtree, base, ignore_errors=True)
        folders = {name: os.path.join(base, name) for name in
                   ("bin", "home", "config", "tmp", "claude-tmp", "files", "files/with space")}
        for folder in folders.values():
            os.mkdir(folder)

        canaries = [os.path.join(folders["home"], "canary.txt"),
                    os.path.join(folders["files"], "canary.txt"),
                    os.path.join(folders["files/with space"], "canary.txt")]
        for path in canaries:
            with open(path, "w") as f:
                f.write(CANARY + "\n")
        cls.forms = {"home": "@~/canary.txt", "absolute": "@" + canaries[1],
                     "quoted": '@"%s"' % canaries[2]}

        cls.api = http.server.ThreadingHTTPServer(("127.0.0.1", 0), FakeApi)
        cls.api.requests = []
        threading.Thread(target=cls.api.serve_forever, daemon=True).start()
        cls.addClassCleanup(cls.api.server_close)
        cls.addClassCleanup(cls.api.shutdown)

        own = {"HOME": folders["home"], "CLAUDE_CONFIG_DIR": folders["config"],
               "CLAUDE_CODE_TMPDIR": folders["claude-tmp"],
               "ANTHROPIC_BASE_URL": "http://127.0.0.1:%d" % cls.api.server_address[1],
               "ANTHROPIC_API_KEY": FAKE_API_KEY}
        clean = {"PATH": folders["bin"] + ":/usr/bin:/bin", "HOME": folders["home"],
                 "CLAUDE_CONFIG_DIR": folders["config"], "TMPDIR": folders["tmp"],
                 "LANG": "en_US.UTF-8"}
        cls.mode = os.path.join(base, "mode.json")
        cls.last_part = load_bridge().LAST_PART
        wrapper = WRAPPER
        for mark, value in (("@PYTHON@", sys.executable), ("@MODE@", repr(cls.mode)),
                            ("@ENV@", repr(own)), ("@CLAUDE@", repr(real)),
                            ("@LAST_PART@", repr(cls.last_part))):
            wrapper = wrapper.replace(mark, value)
        with open(os.path.join(folders["bin"], "claude"), "w") as f:
            f.write(wrapper)
        os.chmod(os.path.join(folders["bin"], "claude"), 0o755)

        version = subprocess.run(
            [real, "--version"], env=dict(clean, DISABLE_AUTOUPDATER="1"), cwd=folders["tmp"],
            stdout=subprocess.PIPE, check=True, timeout=60).stdout.decode().strip()
        print("installed claude: " + version, file=sys.stderr, flush=True)

        env_file = os.path.join(base, "env")
        with open(env_file, "w") as f:
            f.write("LLM_API_KEY=%s\n" % KEY)
        cls.port = free_port()
        process = subprocess.Popen(
            [sys.executable, "-I", "-B", SCRIPT, "--port", str(cls.port), "--env-file", env_file],
            env=clean, cwd=base, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        cls.console = []

        def stop():
            process.terminate()
            try:
                process.wait(timeout=WAIT)
            finally:
                process.kill()
                reader.join(WAIT)
                process.stdout.close()

        first = process.stdout.readline()
        reader = threading.Thread(
            target=lambda: cls.console.extend(iter(process.stdout.readline, b"")), daemon=True)
        reader.start()
        cls.addClassCleanup(stop)
        if b"listens" not in first:
            raise RuntimeError("the bridge did not start: %r" % first)

    def call(self, user, system="Translate.", variable=True, last_part=True):
        """One call through the bridge. Returns the model requests that reached the fake API."""
        with open(self.mode, "w") as f:
            json.dump({"variable": variable, "last_part": last_part}, f)
        del self.api.requests[:]
        connection = http.client.HTTPConnection("127.0.0.1", self.port, timeout=90)
        try:
            connection.request(
                "POST", PATH, json.dumps(request_body(user=user, system=system)),
                {"Content-Type": "application/json", "Authorization": "Bearer " + KEY})
            response = connection.getresponse()
            self.status, self.answer = response.status, json.loads(response.read())
        finally:
            connection.close()
        requests = []
        for method, path, headers, body in self.api.requests:
            # No login of this machine: only the fake key, never a token.
            self.assertIsNone(headers.get("Authorization"), "a login token was sent")
            if method == "POST" and path.split("?")[0] == "/v1/messages":
                self.assertEqual(FAKE_API_KEY, headers.get("x-api-key"))
                requests.append(json.loads(body))
                self.assertEqual([], requests[-1].get("tools", []), "a tool is offered")
        return requests

    def assert_answered(self):
        self.assertEqual(200, self.status, (self.answer, self.console[-3:]))
        self.assertEqual(REPLY, self.answer["choices"][0]["message"]["content"])

    def holds(self, requests, value):
        return any(value in item for item in strings_of(requests))

    def test_the_exact_command_works_as_a_whole(self):
        picture = image("image/png", tiny_png())

        requests = self.call([text("first-mark"), picture, text("second-mark")],
                             system="system-mark")

        self.assert_answered()
        self.assertEqual("stop", self.answer["choices"][0]["finish_reason"])
        self.assertEqual({"prompt_tokens": 11, "completion_tokens": 5}, self.answer["usage"])
        self.assertEqual(1, len(requests))
        self.assertTrue(self.holds(requests[0]["system"], "system-mark"))
        sent = [block for message in requests[0]["messages"] if message["role"] == "user"
                and isinstance(message["content"], list) for block in message["content"]]
        ours = [block.get("text") or block["type"] for block in sent
                if block["type"] == "image"
                or block.get("text") in ("first-mark", "second-mark", self.last_part)]
        self.assertEqual(["first-mark", "image", "second-mark", self.last_part], ours)
        self.assertEqual(4600, requests[0]["max_tokens"])

    def check_paths(self, variable, last_part, leaks):
        for name, form in self.forms.items():
            for order in ("text", "image, then text"):
                with self.subTest(form=name, order=order):
                    literal = "Please read %s today, case %s %s" % (form, name, order)
                    user = [text(literal)]
                    if order != "text":
                        user.insert(0, image("image/png", tiny_png()))

                    requests = self.call(user, variable=variable, last_part=last_part)

                    self.assert_answered()
                    self.assertTrue(self.holds(requests, literal), "the text was not sent")
                    self.assertEqual(leaks, self.holds(requests, CANARY),
                                     "the canary file in the model request")

    def test_no_file_is_read_as_the_bridge_runs_claude(self):
        self.check_paths(variable=True, last_part=True, leaks=False)

    def test_the_variable_alone_stops_reading_a_file(self):
        self.check_paths(variable=True, last_part=False, leaks=False)

    def test_the_fixed_last_part_alone_stops_reading_a_file(self):
        self.check_paths(variable=False, last_part=True, leaks=False)

    def test_control_without_both_barriers_the_file_is_read(self):
        self.check_paths(variable=False, last_part=False, leaks=True)

    def test_a_leading_slash_reaches_the_model_as_text(self):
        requests = self.call("/cost slash-mark")

        self.assert_answered()
        self.assertTrue(self.holds(requests, "/cost slash-mark"), "the text was not sent")

    def test_control_without_the_last_part_a_leading_slash_does_not_reach_the_model(self):
        requests = self.call("/cost slash-mark", last_part=False)

        self.assertFalse(self.holds(requests, "/cost slash-mark"), (self.status, self.answer))

    def test_a_path_in_the_system_message_is_not_expanded(self):
        system = "Translate. " + " ".join(self.forms.values()) + " system-mark"
        for barriers in (True, False):
            with self.subTest(barriers=barriers):
                requests = self.call("Hello", system=system, variable=barriers,
                                     last_part=barriers)

                self.assert_answered()
                self.assertTrue(any(self.holds(r["system"], system) for r in requests),
                                "the system message was not sent")
                self.assertFalse(self.holds(requests, CANARY), "the canary file was read")


def check_installed_claude():
    argv = [a for a in sys.argv[1:] if a != INSTALLED]
    case = type("InstalledClaudeTest", (InstalledClaudeChecks, unittest.TestCase), {})
    suite = unittest.defaultTestLoader.loadTestsFromTestCase(case)
    result = unittest.TextTestRunner(verbosity=2 if "-v" in argv else 1).run(suite)
    sys.exit(0 if result.wasSuccessful() else 1)


if __name__ == "__main__":
    if INSTALLED in sys.argv:
        check_installed_claude()
    unittest.main()
