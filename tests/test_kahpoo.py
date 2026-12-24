"""End-to-end tests: a real server process with a fake agent. Run: python3 -m unittest -v"""
import base64
import json
import signal
import shutil
import os
import socket
import subprocess
import sys
import tempfile
import time
import unittest
import urllib.error
import urllib.request
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
FAKE = Path(__file__).resolve().parent / "fake_codex.py"


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class KahpooTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.data = Path(cls.tmp.name)
        cls.log = cls.data / "codex-calls.log"
        cls.port = free_port()
        cls.env = {**os.environ, "KAHPOO_DATA": str(cls.data), "PORT": str(cls.port),
                   "CODEX_BIN": os.environ.get("CODEX_BIN", str(FAKE)), "FAKE_CODEX_LOG": str(cls.log), "PUBLIC_URL": "http://x",
                   "FAKE_CODEX_LOST": str(cls.data / "lost-threads.txt")}
        FAKE.chmod(0o755)
        cls.proc = subprocess.Popen([sys.executable, str(REPO / "server.py")], env=cls.env,
                                    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(50):
            try:
                urllib.request.urlopen(f"http://127.0.0.1:{cls.port}/icon.png")
                break
            except OSError:
                time.sleep(0.1)

    @classmethod
    def tearDownClass(cls):
        cls.proc.terminate()
        cls.proc.wait()
        cls.tmp.cleanup()

    # ---------- helpers ----------

    def call(self, method, path, body=None, token=None, raw=None):
        data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
        req = urllib.request.Request(f"http://127.0.0.1:{self.port}{path}", data=data, method=method)
        req.add_header("Content-Type", "application/json")
        if token:
            req.add_header("X-Key", token)
        try:
            with urllib.request.urlopen(req) as r:
                b = r.read()
                return r.status, (json.loads(b) if r.headers.get_content_type() == "application/json" else b)
        except urllib.error.HTTPError as e:
            b = e.read()
            try:
                return e.code, json.loads(b)
            except ValueError:
                return e.code, b

    def invite(self, uid, name=None, lang="en"):
        out = subprocess.run([sys.executable, str(REPO / "server.py"), "invite", uid, name or uid.title(), "--lang", lang],
                             env=self.env, capture_output=True, text=True, check=True).stdout
        return out.strip().rsplit("t=", 1)[1]

    def join(self, uid, pin="246810", lang="en"):
        code, j = self.call("POST", "/api/setup", {"invite": self.invite(uid, lang=lang), "pin": pin})
        self.assertEqual(code, 200, j)
        return j["token"]

    def say(self, token, text, **extra):
        self.assertEqual(self.call("POST", "/api/send", {"text": text, **extra}, token)[0], 200)
        for _ in range(100):
            j = self.call("GET", "/api/messages?after=-1", token=token)[1]
            if not j["busy"]:
                return j
            time.sleep(0.05)
        self.fail("agent never finished")

    def texts(self, token):
        return [m["text"] for m in self.call("GET", "/api/messages?after=-1", token=token)[1]["messages"]]

    # ---------- tests ----------

    def test_invite_setup_and_sign_in(self):
        t = self.invite("ann", "Ann")
        self.assertEqual(self.call("POST", "/api/setup", {"invite": t, "pin": "12ab"}), (400, {"error": "pin_format"}))
        code, j = self.call("POST", "/api/setup", {"invite": t, "pin": "135790"})
        self.assertEqual(code, 200)
        self.assertEqual(self.call("GET", "/api/me", token=j["token"])[1], {"name": "Ann", "owner": False, "used": 0, "quota_mb": 0, "bot": {"name": "", "avatar": 0}, "theme": "slate"})
        self.assertEqual(self.call("POST", "/api/setup", {"invite": t, "pin": "111111"}), (403, {"error": "invite_invalid"}))
        self.assertIn({"id": "ann", "name": "Ann"}, self.call("GET", "/api/people")[1]["people"])
        self.assertEqual(self.call("POST", "/api/login", {"user": "ann", "pin": "000000"})[0], 401)
        self.assertEqual(self.call("POST", "/api/login", {"user": "ann", "pin": "135790"})[0], 200)
        self.assertEqual(self.call("GET", "/api/me", token="nope")[0], 403)
        cfg = (self.data / "users.json").read_text()
        self.assertNotIn("135790", cfg)
        self.assertNotIn(j["token"], cfg)

    def test_lockout_is_per_account(self):
        self.join("lock1", "222222")
        self.join("lock2", "222222")  # same PIN as someone else is fine
        for _ in range(10):
            self.call("POST", "/api/login", {"user": "lock1", "pin": "000000"})
        self.assertEqual(self.call("POST", "/api/login", {"user": "lock1", "pin": "222222"}), (429, {"error": "locked"}))
        self.assertEqual(self.call("POST", "/api/login", {"user": "lock2", "pin": "222222"})[0], 200)

    def test_people_are_isolated(self):
        a, b = self.join("iso_a"), self.join("iso_b")
        self.say(a, "secret from a MAKEFILE")
        self.assertEqual(self.texts(b), [])
        self.assertEqual(self.call("GET", "/files/made.txt", token=b)[0], 404)
        self.assertEqual(self.call("GET", "/files/made.txt", token=a)[0], 200)
        self.assertEqual(self.call("GET", "/files/..%2F..%2F..%2Fusers.json", token=a)[0], 404)
        self.assertEqual(self.call("GET", "/api/conversations", token=b)[1]["conversations"], [])

    def test_results_scratch_and_generated_images(self):
        t = self.join("files")
        j = self.say(t, "please MAKEFILE and MAKEIMG")
        self.assertEqual(j["messages"][-1]["files"], ["made.txt"])  # hidden scratch work is not a result
        gen = self.data / "codex-home" / "generated_images"
        self.assertEqual(list(gen.iterdir()) if gen.exists() else [], [])
        self.assertTrue(list((self.data / "users/files/workspace/tmp/generated").glob("*/img.png")))
        code, j = self.call("PUT", "/api/upload?name=.hidden", token=t, raw=b"x")
        self.assertEqual((code, j["name"]), (200, "_.hidden"))

    def test_each_conversation_is_its_own_agent_thread(self):
        t = self.join("conv")
        self.say(t, "first")
        self.say(t, "second")
        calls = self.log.read_text().splitlines()
        self.assertTrue(calls[-1].startswith("exec resume "))
        first_thread = calls[-1].split()[2]
        self.assertEqual(self.call("POST", "/api/new", token=t)[0], 200)
        self.assertEqual(self.texts(t), [])
        self.assertEqual(self.call("POST", "/api/new", token=t)[0], 200)  # already blank: no-op
        self.say(t, "other topic")
        self.assertFalse(self.log.read_text().splitlines()[-1].startswith("exec resume"))
        convs = self.call("GET", "/api/conversations", token=t)[1]["conversations"]
        self.assertEqual([c["title"] for c in convs], ["other topic", "first"])
        self.assertEqual(self.call("POST", f"/api/conversations/{convs[1]['id']}/open", token=t)[0], 200)
        self.say(t, "back again")
        self.assertIn(f"exec resume {first_thread} ", self.log.read_text().splitlines()[-1] + " ")

    def test_delete_and_quota(self):
        t = self.join("quota")
        self.say(t, "keep me")
        current = self.call("GET", "/api/conversations", token=t)[1]["conversations"][0]["id"]
        self.call("POST", "/api/conversations/delete", {"ids": [current]}, t)
        self.assertEqual(len(self.call("GET", "/api/conversations", token=t)[1]["conversations"]), 1)  # open one survives
        for i in range(19):
            self.assertEqual(self.call("POST", "/api/new", token=t)[0], 200)
            self.say(t, f"chat {i}")
        self.assertEqual(self.call("POST", "/api/new", token=t), (409, {"error": "full"}))
        old = self.call("GET", "/api/conversations", token=t)[1]["conversations"][-1]
        thread = json.loads((self.data / "users/quota/convs" / f"{old['id']}.json").read_text())["thread"]
        session = self.data / "codex-home/sessions/2026" / f"rollout-x-{thread}.jsonl"
        session.parent.mkdir(parents=True, exist_ok=True)
        session.write_text("{}")
        self.call("POST", "/api/conversations/delete", {"ids": [old["id"], "../../users"]}, t)
        self.assertFalse(session.exists())
        self.assertEqual(self.call("POST", "/api/new", token=t)[0], 200)

    def test_file_versions(self):
        t, other = self.join("ver1"), self.join("ver2")
        last = lambda j: j["messages"][-1]
        get = lambda name, v, tok=t: self.call("GET", f"/files/{name}?v={v}", token=tok)
        def rows(name):  # the chat's versions of a file, newest first, as the messages carry them
            out = []
            for m in self.call("GET", "/api/messages?after=-1", token=t)[1]["messages"]:
                v = (m.get("vers") or {}).get(name)
                if v and (not out or out[-1] != v):
                    out.append(v)
            return out[::-1]
        v1 = last(self.say(t, "WRITE:poster.txt=one"))["vers"]["poster.txt"]
        v2 = last(self.say(t, "WRITE:poster.txt=two"))["vers"]["poster.txt"]
        self.assertNotEqual(v1, v2)
        self.assertEqual(get("poster.txt", v1), (200, b"one"))           # the first message still shows the first one,
        self.assertEqual(get("poster.txt", v2), (200, b"two"))           # though the agent rewrote the file in place
        self.say(t, "WRITE:poster.txt=two")                               # rewritten, same content: no new version
        self.assertEqual(rows("poster.txt"), [v2, v1])
        self.say(t, "WRITE:copy.txt=one")                                 # the same content under another name: one copy
        self.assertEqual(len([b for b in (self.data / "users/ver1/versions").iterdir()]), 2)
        self.assertEqual(get("poster.txt", v1, other)[0], 410)            # someone else's versions aren't theirs to see
        self.assertEqual(get("poster.txt", "../../users.json")[0], 410)

        # putting the first one back keeps the second, and the agent hears of it at its next turn
        self.assertEqual(self.call("POST", "/api/versions/restore", {"name": "poster.txt", "v": v1}, t)[0], 200)
        self.assertEqual((self.data / "users/ver1/workspace/files/poster.txt").read_text(), "one")
        self.assertEqual(rows("poster.txt"), [v1, v2, v1])
        self.assertEqual(self.call("POST", "/api/versions/restore", {"name": "../x", "v": v1}, t)[0], 404)
        self.assertIn("files/poster.txt", last(self.say(t, "ECHOALL next"))["text"])

        # past the limit the oldest go; a content a kept version still uses stays; the message says what went
        for n in range(3, 7):
            self.say(t, f"WRITE:poster.txt=v{n}")
        j = self.call("GET", "/api/messages?after=-1", token=t)[1]
        self.assertEqual(get("poster.txt", v2)[0], 410)                   # 7 versions: the 2 oldest went
        self.assertEqual(get("poster.txt", v1)[0], 200)                   # copy.txt's only version
        self.assertIn(v2, j["gone"])                                      # every poll says so, for replies already drawn too
        self.assertNotIn(v1, j["gone"])

        # another chat's poster.txt is its own history; back in the first chat, the page learns the file changed
        first, mine = j["epoch"], rows("poster.txt")[0]
        self.call("POST", "/api/new", token=t)
        fresh = last(self.say(t, "WRITE:poster.txt=fresh"))["vers"]["poster.txt"]
        self.assertEqual(rows("poster.txt"), [fresh])
        second = self.call("GET", "/api/messages?after=-1", token=t)[1]["epoch"]
        self.assertEqual(self.call("POST", f"/api/conversations/{first}/open", token=t)[0], 200)
        self.assertEqual(self.call("GET", "/api/messages?after=-1", token=t)[1]["now"]["poster.txt"], fresh)  # not `mine`:
        self.assertNotEqual(fresh, mine)                                  # so the page offers to carry on from `mine`
        self.assertEqual(self.call("POST", f"/api/conversations/{second}/open", token=t)[0], 200)

        # clearing earlier versions keeps every file as it is now, and versions count toward the space used
        used = lambda: self.call("GET", "/api/me", token=t)[1]["used"]
        before = used()
        self.assertEqual(self.call("POST", "/api/clean", {"what": "versions"}, t)[0], 200)
        self.assertLess(used(), before)
        self.assertEqual(self.call("GET", "/files/poster.txt", token=t), (200, b"fresh"))

    def test_offline_page(self):
        page = self.call("GET", "/")[1].decode()
        sw = self.call("GET", "/sw.js")[1].decode()
        head = json.loads("[" + sw.split("\n", 1)[0].split("SHELL_VERSION = ", 1)[1].replace(", SHELL = ", ",").rstrip(";") + "]")
        version, shell = head
        self.assertIn(f'src="/js/core.js?v={version}"', page)           # the page asks for its code by version
        self.assertIn(f"/js/core.js?v={version}", shell)                  # and that's what's kept for offline
        self.assertEqual(shell[0], "/")
        self.assertFalse([u for u in shell if u.startswith(("/api", "/files", "/join", "/manifest"))])  # nothing personal
        self.assertEqual(self.call("GET", f"/js/core.js?v={version}")[0], 200)

    def test_a_send_is_taken_once(self):
        t = self.join("once")
        body = {"text": "hello once", "rid": "same-send-1234"}
        import concurrent.futures
        with concurrent.futures.ThreadPoolExecutor(5) as ex:  # an answer lost, then sent again, some at once
            codes = list(ex.map(lambda _: self.call("POST", "/api/send", body, t)[0], range(5)))
        self.assertEqual(codes, [200] * 5)
        msgs = self.call("GET", "/api/messages?after=-1", token=t)[1]["messages"]
        self.assertEqual(sum(m["role"] == "me" for m in msgs), 1)

    def test_a_restart_mid_job(self):
        """The agent is stopped with the server, and the chat says the job was cut off; nothing runs again. The job
        cut off here waited behind one that finished, so the chat ends in that answer, not in the lost message."""
        with tempfile.TemporaryDirectory() as d:
            env = {**self.env, "KAHPOO_DATA": d, "PORT": str(free_port()), "FAKE_CODEX_LOG": d + "/calls.log"}
            port = env["PORT"]
            def serve():
                p = subprocess.Popen([sys.executable, str(REPO / "server.py")], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                for _ in range(50):
                    try:
                        urllib.request.urlopen(f"http://127.0.0.1:{port}/icon.png")
                        return p
                    except OSError:
                        time.sleep(0.1)
            def call(method, path, body=None, token=None):
                req = urllib.request.Request(f"http://127.0.0.1:{port}{path}", method=method,
                                             data=json.dumps(body).encode() if body is not None else None,
                                             headers={"Content-Type": "application/json", **({"X-Key": token} if token else {})})
                with urllib.request.urlopen(req) as r:
                    return json.loads(r.read())
            p = serve()
            link = subprocess.run([sys.executable, str(REPO / "server.py"), "invite", "cut", "Cut"], env=env,
                                  capture_output=True, text=True, check=True).stdout.strip()
            t = call("POST", "/api/setup", {"invite": link.rsplit("t=", 1)[1], "pin": "246810"})["token"]
            agents = lambda: set(subprocess.run(["pgrep", "-f", "fake_codex.py"], capture_output=True, text=True).stdout.split())
            others = agents()  # another test's, still finishing
            call("POST", "/api/send", {"text": "first"}, t)
            call("POST", "/api/send", {"text": "SLOW job"}, t)
            for _ in range(50):
                if os.path.exists(d + "/calls.log") and open(d + "/calls.log").read().count("\n") == 2:
                    break
                time.sleep(0.1)
            running = agents() - others
            self.assertTrue(running)
            p.send_signal(signal.SIGTERM)
            p.wait(5)
            time.sleep(0.5)
            self.assertFalse(running & agents())                    # the agent went with the server
            p = serve()
            try:
                msgs = call("GET", "/api/messages?after=-1", token=t)["messages"]
                self.assertEqual([m["role"] for m in msgs], ["me", "me", "bot", "bot"])
                self.assertIn("restarted", msgs[-1]["text"])
                time.sleep(0.5)
                self.assertEqual(open(d + "/calls.log").read().count("\n"), 2)  # not run again
            finally:
                p.terminate()
                p.wait()

    def test_doctor(self):
        """It says what's wrong and how to fix it, exits 1 on a required failure, and never passes what it couldn't check."""
        with tempfile.TemporaryDirectory() as d:
            env = {**self.env, "KAHPOO_DATA": d, "PORT": str(free_port()), "CODEX_BIN": "/nonexistent/codex", "AGENT": "codex"}
            r = subprocess.run([sys.executable, str(REPO / "server.py"), "doctor", "--json"], env=env, capture_output=True, text=True)
            self.assertEqual(r.returncode, 1)
            j = json.loads(r.stdout)
            status = {c["check"]: c["status"] for c in j["checks"]}
            self.assertEqual(status["agent (codex)"], "FAIL")
            self.assertEqual(status["agent signed in"], "SKIP")           # not a PASS: there was nothing to ask
            self.assertEqual(status["sandbox"], "SKIP")
            self.assertEqual(status["server"], "WARN")
            self.assertTrue(all(c["fix"] for c in j["checks"] if c["status"] != "PASS" and c["check"] != "sandbox"))

    def test_leaving_the_page_ends_in_use(self):
        t = self.join("leaver")
        self.call("GET", "/api/messages?after=-1&look=1", token=t)
        self.assertEqual(self.call("POST", "/api/away", token=t)[0], 200)
        self.assertEqual(self.call("POST", "/api/away")[0], 403)

    def test_theme_colour_is_kept_per_person(self):
        a, b = self.join("tint"), self.join("plain3")
        self.assertEqual(self.call("GET", "/api/me", token=a)[1]["theme"], "slate")    # the default
        self.assertEqual(self.call("POST", "/api/theme", {"theme": "neon"}, a)[0], 400)
        self.assertEqual(self.call("POST", "/api/theme", {"theme": "plum"}, a)[0], 200)
        self.assertEqual(self.call("GET", "/api/me", token=a)[1]["theme"], "plum")
        self.assertEqual(self.call("GET", "/api/me", token=b)[1]["theme"], "slate")    # someone else's stays
        self.assertEqual(self.call("GET", "/icons/plum.png")[0], 200)        # the home-screen icon in each colour
        self.assertNotEqual(self.call("GET", "/icons/neon.png")[0], 200)
        m = json.loads(self.call("GET", "/manifest.webmanifest?theme=plum")[1])
        self.assertEqual(m["icons"][0]["src"], "/icons/plum.png?v=4")
        m = json.loads(self.call("GET", "/manifest.webmanifest?theme=../etc")[1])
        self.assertEqual(m["icons"][0]["src"], "/apple-touch-icon.png?v=4")           # anything else: the default
        css = (REPO / "css/app.css").read_text()
        for t in ("blue", "green", "terra", "plum", "rose", "amber"):                    # each has light and dark colours
            self.assertEqual(css.count(f':root[data-accent="{t}"]'), 2, t)

    def test_one_tap_clean_up(self):
        t = self.join("clean")
        self.say(t, "MAKEFILE")                                       # made.txt: shown in this chat
        ws = self.data / "users/clean/workspace"
        old = time.time() - 3600
        for name in ("files/left.png", "files/fresh.png", "tmp/layer.png"):
            (ws / name).parent.mkdir(exist_ok=True)
            (ws / name).write_bytes(b"x" * 1000)
        for name in ("files/left.png", "files/made.txt"):
            os.utime(ws / name, (old, old))
        self.assertEqual(self.call("POST", "/api/clean", {"what": "everything?"}, t)[0], 400)
        code, j = self.call("POST", "/api/clean", {"what": "files"}, t)
        self.assertEqual(code, 200)
        self.assertGreaterEqual(j["freed"], 1000)                      # left.png; the draft stays
        self.assertFalse((ws / "files/left.png").exists())            # no chat shows it
        self.assertTrue((ws / "files/made.txt").exists())             # this chat shows it
        self.assertTrue((ws / "files/fresh.png").exists())            # minutes old: maybe an upload on its way
        self.assertTrue((ws / "tmp/layer.png").exists())              # drafts are their own choice
        self.assertEqual(self.call("POST", "/api/clean", {"what": "drafts"}, t)[0], 200)
        self.assertEqual(list((ws / "tmp").iterdir()), [])            # scratch: all of it
        self.assertTrue((ws / "files/made.txt").exists())
        self.call("POST", "/api/new", token=t)
        self.say(t, "second chat")
        code, j = self.call("POST", "/api/clean", {"what": "all"}, t)
        self.assertEqual(code, 200)
        convs = self.call("GET", "/api/conversations", token=t)[1]["conversations"]
        self.assertEqual(convs, [])                                   # a blank chat is open, and blank ones are not listed
        self.assertEqual(self.texts(t), [])
        self.assertFalse((ws / "files/made.txt").exists())            # went with its chat
        self.assertTrue((self.data / "users.json").exists())

    def test_a_chat_hears_its_drafts_were_deleted(self):
        t = self.join("told")
        self.say(t, "MAKEDRAFT")                                      # chat A leaves tmp/poster/layer.png
        a = self.call("GET", "/api/conversations", token=t)[1]["conversations"][0]["id"]
        conv = lambda cid: json.loads((self.data / "users/told/convs" / f"{cid}.json").read_text())
        self.assertEqual(conv(a)["drafts"], ["tmp/poster/layer.png"])
        self.call("POST", "/api/new", token=t)
        self.say(t, "hello")                                          # chat B: made nothing
        self.call("POST", "/api/clean", {"what": "drafts"}, t)
        self.assertEqual([(d["path"], d["why"]) for d in conv(a)["deleted"]], [("tmp/poster/layer.png", "clean")])
        self.assertEqual(conv(a)["drafts"], [])
        self.say(t, "ECHOALL in B")
        self.assertNotIn("layer.png", self.texts(t)[-1])               # B never had it
        self.call("POST", f"/api/conversations/{a}/open", token=t)
        self.say(t, "FAILLOGIN in A")                                 # a failed turn heard nothing
        self.assertFalse(conv(a)["deleted"][0].get("told"))
        self.say(t, "ECHOALL in A")
        self.assertIn("tmp/poster/layer.png", self.texts(t)[-1])       # A hears it, once
        self.say(t, "ECHOALL again")
        self.assertNotIn("layer.png", self.texts(t)[-1])
        many = conv(a)
        many["deleted"] = [{"path": f"tmp/p{i}.png", "ts": 1, "why": "clean"} for i in range(25)]
        (self.data / "users/told/convs" / f"{a}.json").write_text(json.dumps(many))
        self.call("POST", f"/api/conversations/{a}/open", token=t)  # read it back from disk
        self.say(t, "ECHOALL many")
        self.assertIn("tmp/p19.png", self.texts(t)[-1])
        self.assertIn("5 more", self.texts(t)[-1])
        self.assertEqual([d["path"] for d in conv(a)["deleted"] if not d.get("told")], [f"tmp/p{i}.png" for i in range(20, 25)])
        self.say(t, "ECHOALL rest")
        self.assertIn("tmp/p24.png", self.texts(t)[-1])                # the five not named last time

    def test_delete_with_files_and_scratch_cleanup(self):
        t = self.join("tidy")
        self.assertEqual(self.call("PUT", "/api/upload?name=sent.txt", token=t, raw=b"x")[0], 200)
        self.say(t, "here", files=["sent.txt"])
        self.say(t, "MAKEFILE")                                   # conversation A: sent.txt, made.txt
        a = self.call("GET", "/api/conversations", token=t)[1]["conversations"][0]["id"]
        self.call("POST", "/api/new", token=t)
        self.say(t, "again", files=["made.txt", "../../users.json"])  # conversation B still shows made.txt
        b = self.call("GET", "/api/conversations", token=t)[1]["conversations"][0]["id"]
        self.call("POST", "/api/new", token=t)
        self.assertGreater(self.call("GET", "/api/me", token=t)[1]["used"], 0)
        files = self.data / "users/tidy/workspace/files"
        code, j = self.call("POST", "/api/conversations/delete", {"ids": [a], "files": True}, t)
        self.assertEqual((code, j["files"]), (200, 1))
        self.assertFalse((files / "sent.txt").exists())
        self.assertTrue((files / "made.txt").exists())             # B still shows it
        self.assertTrue((self.data / "users.json").exists())
        self.call("POST", "/api/conversations/delete", {"ids": [b]}, t)  # files not asked for: kept
        self.assertTrue((files / "made.txt").exists())
        tmp = self.data / "users/tidy/workspace/tmp"
        (tmp / "old/deep").mkdir(parents=True)
        for f in (tmp / "old/deep/layer.png", tmp / "fresh.png"):
            f.write_text("x")
        os.utime(tmp / "old/deep/layer.png", (time.time() - 8 * 86400,) * 2)
        self.say(t, "next job")
        self.assertFalse((tmp / "old").exists())                  # scratch older than a week, and its empty folders
        self.assertTrue((tmp / "fresh.png").exists())

    def test_links_the_agent_leaves_lead_nowhere(self):
        """Whatever the agent can write may be a symlink out; the (unsandboxed) server must not follow it."""
        t = self.join("linker")
        self.say(t, "hi")
        ws = self.data / "users/linker/workspace"
        out = self.data / "outside"
        out.mkdir()
        (out / "old.txt").write_text("keep")
        os.utime(out / "old.txt", (time.time() - 30 * 86400,) * 2)
        (out / "mine.txt").write_text("keep")
        os.symlink(self.data / "users.json", ws / "files/secret.txt")       # a file link
        self.assertEqual(self.call("GET", "/files/secret.txt", token=t)[0], 404)
        os.symlink(out / "planted.png", ws / "files/up.png")                  # a dangling link, then an upload by that name
        code, j = self.call("PUT", "/api/upload?name=up.png", token=t, raw=b"x")
        self.assertEqual(code, 200)
        self.assertNotEqual(j["name"], "up.png")
        self.assertFalse((out / "planted.png").exists())
        (ws / "skills/evil").mkdir(parents=True)                              # a skill carrying a link to a secret
        (ws / "skills/evil/SKILL.md").write_text("---\nname: evil\ndescription: x\n---\n")
        os.symlink(self.data / "users.json", ws / "skills/evil/leak.json")
        shutil.rmtree(ws / "tmp")
        os.symlink(out, ws / "tmp")                                           # scratch folder pointed elsewhere
        (ws / "AGENTS.md").unlink()
        os.symlink(out / "mine.txt", ws / "AGENTS.md")                        # the server rewrites AGENTS.md
        self.say(t, "next")
        self.assertTrue((ws / ".agents/skills/evil/SKILL.md").exists())
        self.assertFalse((ws / ".agents/skills/evil/leak.json").exists())
        self.assertTrue((out / "old.txt").exists())                           # scratch cleanup stayed home
        self.assertEqual((out / "mine.txt").read_text(), "keep")
        self.assertFalse((ws / "tmp").is_symlink())
        shutil.rmtree(ws / "files")
        os.symlink(self.data, ws / "files")                                   # the whole files/ folder pointed elsewhere
        self.assertEqual(self.call("GET", "/files/users.json", token=t)[0], 404)
        (ws / "files/page.html").write_text("<script>1</script>")
        r = urllib.request.urlopen(urllib.request.Request(f"http://127.0.0.1:{self.port}/files/page.html", headers={"X-Key": t}))
        self.assertIn("sandbox", r.headers["Content-Security-Policy"])        # agent-made pages can't read the sign-in

    def test_links_left_before_a_restart(self):
        """The cleanup when someone is first loaded after a restart must not follow links either."""
        tok = self.join("restarted")
        ws = self.data / "users/restarted/workspace"
        out = self.data / "outside2"
        out.mkdir()
        (out / "old.txt").write_text("keep")
        os.utime(out / "old.txt", (time.time() - 30 * 86400,) * 2)
        shutil.rmtree(ws / "tmp")
        os.symlink(out, ws / "tmp")
        port = free_port()  # a fresh server on the same data: nobody is loaded yet
        proc = subprocess.Popen([sys.executable, str(REPO / "server.py")], env={**self.env, "PORT": str(port)},
                                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            for _ in range(50):
                try:
                    req = urllib.request.Request(f"http://127.0.0.1:{port}/api/me", headers={"X-Key": tok})
                    urllib.request.urlopen(req).read()
                    break
                except OSError:
                    time.sleep(0.1)
        finally:
            proc.terminate()
            proc.wait()
        self.assertTrue((out / "old.txt").exists())
        self.assertFalse((ws / "tmp").is_symlink())

    def test_settings_page(self):
        boss, other = self.join("boss2"), self.join("plain2")
        subprocess.run([sys.executable, str(REPO / "server.py"), "user", "boss2", "--owner"], env=self.env, check=True, capture_output=True)
        self.assertEqual(self.call("GET", "/api/admin/settings", token=other)[0], 403)
        self.assertEqual(self.call("GET", "/api/admin/usage", token=other)[0], 403)
        self.assertNotIn("account", self.call("GET", "/api/me", token=other)[1])  # usage only in the owner's Usage
        code, u = self.call("GET", "/api/admin/usage", token=boss)
        self.assertEqual((code, sorted(u)), (200, ["account", "gate", "usage"]))
        j = self.call("GET", "/api/admin/settings", token=boss)[1]
        self.assertEqual((j["settings"]["keep_convs"], j["settings"]["web_search"]), (20, True))
        for bad in ({"keep_convs": 0}, {"gate_5h": "60"}, {"web_search": 1}, {"nope": 1}):
            self.assertEqual(self.call("POST", "/api/admin/settings", bad, boss)[0], 400, bad)
        self.assertEqual(self.call("GET", "/api/admin/settings", token=boss)[1]["settings"]["keep_convs"], 20)  # nothing half-saved
        try:
            j = self.call("POST", "/api/admin/settings", {"keep_convs": 1, "web_search": False, "quota_mb": 1}, boss)[1]
            self.assertEqual(j["settings"]["keep_convs"], 1)
            self.say(other, "first")
            self.assertEqual(self.call("POST", "/api/new", token=other), (409, {"error": "full"}))  # applies at once
            self.assertIn('web_search="disabled"', self.log.read_text().splitlines()[-1])
            self.call("PUT", "/api/upload?name=big.bin", token=other, raw=b"x" * 1_500_000)
            self.assertEqual(self.call("POST", "/api/send", {"text": "hi"}, other), (413, {"error": "space_full", "quota_mb": 1}))
            self.say(boss, "the owner has no space limit")
            self.assertEqual(self.call("GET", "/api/me", token=other)[1]["quota_mb"], 1)
        finally:
            self.call("POST", "/api/admin/settings", {"keep_convs": 20, "web_search": True, "quota_mb": 0}, boss)

    def test_orphan_files_expire(self):
        t = self.join("orph")
        self.say(t, "MAKEFILE")
        cid = self.call("GET", "/api/conversations", token=t)[1]["conversations"][0]["id"]
        self.call("POST", "/api/new", token=t)
        self.say(t, "other")
        self.call("POST", "/api/conversations/delete", {"ids": [cid]}, t)  # files kept for now
        files, marks = self.data / "users/orph/workspace/files", self.data / "users/orph/orphans.json"
        self.assertIn("made.txt", json.loads(marks.read_text()))
        self.say(t, "still here")
        self.assertTrue((files / "made.txt").exists())
        old = time.time() - 31 * 86400
        marks.write_text(json.dumps({"made.txt": old}))
        os.utime(files / "made.txt", (old, old))
        self.say(t, "a month later")
        self.assertFalse((files / "made.txt").exists())
        self.assertEqual(json.loads(marks.read_text()), {})

    def test_change_pin_and_sign_out(self):
        t = self.join("pin", "246810")
        other = self.call("POST", "/api/login", {"user": "pin", "pin": "246810"})[1]["token"]
        self.assertEqual(self.call("POST", "/api/pin", {"old": "111111", "new": "135790"}, t), (400, {"error": "old_pin_wrong"}))
        code, j = self.call("POST", "/api/pin", {"old": "246810", "new": "135790"}, t)
        self.assertEqual(code, 200)
        self.assertEqual(self.call("GET", "/api/me", token=other)[0], 403)
        self.assertEqual(self.call("GET", "/api/me", token=t)[0], 403)
        self.assertEqual(self.call("GET", "/api/me", token=j["token"])[0], 200)
        self.assertEqual(self.call("POST", "/api/logout", token=j["token"])[0], 200)
        self.assertEqual(self.call("GET", "/api/me", token=j["token"])[0], 403)

    def test_agent_language_follows_account(self):
        self.join("zh", lang="zh-TW")
        agents = (self.data / "users/zh/workspace/AGENTS.md").read_text()
        self.assertIn("繁體中文", agents)
        t = self.join("en_user")
        self.assertIn("personal assistant", (self.data / "users/en_user/workspace/AGENTS.md").read_text())
        self.assertEqual(self.call("POST", "/api/send", {"text": " "}, t), (400, {"error": "empty"}))


    def test_personal_instructions(self):
        t = self.join("prefs", lang="zh-TW")
        self.assertEqual(self.call("GET", "/api/prompt", token=t)[1], {"text": "", "limit": 4000})
        self.assertEqual(self.call("POST", "/api/prompt", {"text": "x" * 4001}, t), (400, {"error": "too_long"}))
        self.assertEqual(self.call("POST", "/api/prompt", {"text": "回答簡短一點"}, t)[0], 200)
        agents = self.data / "users/prefs/workspace/AGENTS.md"
        agents.write_text("the agent scribbled over this")  # the workspace is the agent's; the server's copy wins
        self.say(t, "hi")
        text = agents.read_text()
        self.assertIn("請你記住的事", text)
        self.assertIn("回答簡短一點", text)
        self.assertLess(text.index("以下面寫的為準"), text.index("回答簡短一點"))  # which wins, said before their words
        self.assertIn("skills/", text)  # where to save skills it creates
        self.assertNotIn("scribbled", text)
        self.assertEqual(self.call("GET", "/api/prompt", token=t)[1]["text"].strip(), "回答簡短一點")
        guide = (self.data / "users/prefs/workspace/KAHPOO.md").read_text()  # how the app works, read when asked
        self.assertIn("最近更新", guide)
        self.assertIn("請卡噗記住的事：有寫", guide)
        self.assertIn("通知：還沒開啟", guide)
        self.assertIn("身分：一般成員", guide)
        self.assertIn("KAHPOO.md", text)

    def test_assistant_name_and_picture(self):
        t = self.join("named", lang="zh-TW")
        self.assertEqual(self.call("GET", "/api/me", token=t)[1]["bot"], {"name": "", "avatar": 0})
        self.assertEqual(self.call("POST", "/api/bot", {"name": "x" * 13}, t), (400, {"error": "too_long"}))
        self.assertEqual(self.call("POST", "/api/bot", {"name": " 小米\n "}, t)[0], 200)
        self.say(t, "hi")
        ws = self.data / "users/named/workspace"
        self.assertIn("你叫「小米」", (ws / "AGENTS.md").read_text())
        self.assertIn("不要拿自己的名字當主詞", (ws / "AGENTS.md").read_text())
        guide = (ws / "KAHPOO.md").read_text()
        self.assertIn("你的名字：小米（對方幫你取的", guide)
        # the picture: JPEG only, kept outside the workspace, served back as image/jpeg
        self.assertEqual(self.call("PUT", "/api/bot/avatar", token=t, raw=b"<svg onload=alert(1)>")[0], 400)
        self.assertEqual(self.call("PUT", "/api/bot/avatar", token=t, raw=b"\xff\xd8\xff" + b"0" * 300_000)[0], 413)
        self.assertEqual(self.call("PUT", "/api/bot/avatar", token=t, raw=b"\xff\xd8\xffjpeg")[0], 200)
        bot = self.call("GET", "/api/me", token=t)[1]["bot"]
        self.assertEqual(bot["name"], "小米")
        self.assertGreater(bot["avatar"], 0)
        self.assertEqual(self.call("GET", "/api/bot/avatar", token=t), (200, b"\xff\xd8\xffjpeg"))
        self.assertEqual(self.call("GET", "/api/bot/avatar")[0], 403)
        self.assertTrue((self.data / "users/named/avatar.jpg").exists())
        self.assertEqual(self.call("POST", "/api/bot/avatar/reset", {}, t)[0], 200)
        self.assertEqual(self.call("GET", "/api/bot/avatar", token=t)[0], 404)
        self.assertEqual(self.call("POST", "/api/bot", {"name": ""}, t)[0], 200)  # back to the default
        self.say(t, "again")
        self.assertIn("你叫「卡噗」", (ws / "AGENTS.md").read_text())

    def test_private_skills(self):
        (self.data / "codex-home/skills/shared-one").mkdir(parents=True, exist_ok=True)
        (self.data / "codex-home/skills/shared-one/SKILL.md").write_text("---\nname: shared-one\n---\n")
        a, b = self.join("sk_a"), self.join("sk_b")
        ws = self.data / "users/sk_a/workspace"
        self.say(a, "remember this MAKESKILL")
        mine = [s for s in self.call("GET", "/api/skills", token=a)[1]["skills"] if s["mine"]]
        self.assertEqual(mine, [{"name": "card-style", "title": "Card style", "hint": "Our family card style", "mine": True}])
        self.assertEqual([s["name"] for s in self.call("GET", "/api/skills", token=b)[1]["skills"]], ["shared-one"])
        self.say(a, "use it", skill="card-style")
        call = self.log.read_text().splitlines()[-1]
        self.assertIn(f"HOME={ws.resolve()} ", call)  # not the host's home, whose ~/.agents/skills are private
        self.assertIn("SKILLS=card-style", call)  # published where Codex looks
        self.assertEqual(self.call("POST", "/api/skills/delete", {"name": "shared-one"}, a)[0], 404)  # host's, not theirs
        self.assertEqual(self.call("POST", "/api/skills/delete", {"name": "../../sk_b"}, a)[0], 404)
        self.assertEqual(self.call("POST", "/api/skills/delete", {"name": "card-style"}, b)[0], 404)
        self.assertEqual(self.call("POST", "/api/skills/delete", {"name": "card-style"}, a)[0], 200)
        self.assertFalse((ws / "skills/card-style").exists())
        self.say(a, "again")
        self.assertIn("SKILLS= ", self.log.read_text().splitlines()[-1] + " ")
        self.assertTrue((self.data / "codex-home/skills/shared-one").exists())


    def test_skill_creator_entry(self):
        creator = self.data / "codex-home/skills/.system/skill-creator"
        creator.mkdir(parents=True, exist_ok=True)
        (creator / "SKILL.md").write_text("---\nname: skill-creator\n---\n")
        t = self.join("maker", lang="zh-TW")
        first = self.call("GET", "/api/skills?lang=zh-TW", token=t)[1]["skills"][0]
        self.assertEqual((first["name"], first["title"], first["create"]), ("skill-creator", "建立新的特別功能", True))
        j = self.say(t, "以後都這樣做", skill="skill-creator")
        self.assertEqual(j["messages"][0]["skill"], "建立新的特別功能")
        self.assertIn("skills/<英文小寫名稱>/SKILL.md", j["messages"][-1]["text"])  # fake agent echoes the prompt's last line
        self.assertEqual(self.call("POST", "/api/skills/delete", {"name": "skill-creator"}, t)[0], 404)


    def test_lost_thread_starts_fresh(self):
        t = self.join("lost", lang="zh-TW")
        self.say(t, "first")
        cid = self.call("GET", "/api/conversations", token=t)[1]["conversations"][0]["id"]
        conv = self.data / "users/lost/convs" / f"{cid}.json"
        old = json.loads(conv.read_text())["thread"]
        (self.data / "lost-threads.txt").write_text(old)  # e.g. the folder was moved
        reply = self.say(t, "second")["messages"][-1]["text"]
        self.assertTrue(reply.startswith("（之前這段對話的內容我讀不到了"), reply)
        self.assertIn("echo: second", reply)
        new = json.loads(conv.read_text())["thread"]
        self.assertTrue(new and new != old)
        self.say(t, "third")
        self.assertIn(f"exec resume {new} ", self.log.read_text().splitlines()[-1])

    def test_usage_log_and_account_gate(self):
        t, boss = self.join("gate1"), self.join("gate2")
        subprocess.run([sys.executable, str(REPO / "server.py"), "user", "gate2", "--owner"], env=self.env, check=True, capture_output=True)
        limits = self.data / "codex-home/fake-limits.json"
        limits.write_text(json.dumps({"primary": 75, "secondary": 10}))  # the account's 5-hour window is past the 60% gate
        try:
            self.say(t, "hello")  # allowed: nobody knew yet; this run reports the limits
            row = json.loads((self.data / "usage.jsonl").read_text().splitlines()[-1])
            self.assertEqual((row["user"], row["input_tokens"], row["limits"]), ("gate1", 1000, {"primary": 75, "secondary": 10}))
            self.assertNotIn("hello", (self.data / "usage.jsonl").read_text())
            code, j = self.call("POST", "/api/send", {"text": "again"}, t)
            self.assertEqual((code, j["error"]), (429, "paused"))
            self.say(boss, "owner still works")
            out = subprocess.run([sys.executable, str(REPO / "server.py"), "usage"], env=self.env, capture_output=True, text=True).stdout
            self.assertIn("gate1", out)
        finally:
            limits.write_text(json.dumps({"primary": 5, "secondary": 5}))
            self.say(boss, "reset")  # the next report reopens the gate for the other tests
        self.say(t, "open again")

    def test_failures_say_why_and_tell_the_owner(self):
        t, boss = self.join("trb1"), self.join("trb2")
        subprocess.run([sys.executable, str(REPO / "server.py"), "user", "trb2", "--owner"], env=self.env, check=True, capture_output=True)
        said = self.say(t, "please FAILLOGIN")["messages"][-1]["text"]
        self.assertIn("sign in again", said)
        self.assertNotIn("codex login", said)  # the fix is the owner's business
        self.assertNotIn("trouble", self.call("GET", "/api/messages?after=-1", token=t)[1])
        self.assertEqual(self.call("GET", "/api/messages?after=-1", token=boss)[1]["trouble"]["kind"], "login")
        self.assertIn('CODEX_HOME="$PWD/codex-home" codex login', self.say(boss, "FAILLOGIN")["messages"][-1]["text"])
        self.assertIn("allowance has run out", self.say(t, "FAILQUOTA")["messages"][-1]["text"])
        self.assertEqual(self.call("GET", "/api/messages?after=-1", token=boss)[1]["trouble"]["kind"], "quota")
        self.say(t, "working again")
        self.assertIsNone(self.call("GET", "/api/messages?after=-1", token=boss)[1]["trouble"])

    def test_push_subscriptions(self):
        t = self.join("push1")
        key = base64.urlsafe_b64decode(self.call("GET", "/api/push/key", token=t)[1]["key"] + "=")
        self.assertEqual((len(key), key[0]), (65, 4))  # an uncompressed P-256 point
        for bad in ("https://evil.example/x", "http://fcm.googleapis.com/x", "https://fcm.googleapis.com.evil.example/x",
                    "https://fcm.googleapis.com:8443/x", "https://me@fcm.googleapis.com/x", "https://storage.googleapis.com/x",
                    "https://notify.windows.com.evil.example/x"):
            self.assertEqual(self.call("POST", "/api/push/subscribe", {"endpoint": bad}, t)[0], 400, bad)
        ep = "https://fcm.googleapis.com/fcm/send/abc"
        self.assertEqual(self.call("POST", "/api/push/subscribe", {"endpoint": ep}, t)[0], 200)
        self.assertEqual(self.call("POST", "/api/push/subscribe", {"endpoint": ep, "app": True}, t)[0], 200)  # again: still one
        subs = json.loads((self.data / "users/push1/push.json").read_text())
        self.assertEqual([s["endpoint"] for s in subs], [ep])
        self.assertTrue(subs[0]["kind"].endswith(" app"))                              # a rough label for the log
        self.assertEqual(self.call("POST", "/api/push/subscribe", {"endpoint": "https://wns2-par02p.notify.windows.com/w/?token=1"}, t)[0], 200)
        self.call("POST", "/api/push/unsubscribe", {"endpoint": ep}, t)
        self.call("POST", "/api/push/unsubscribe", {"endpoint": "https://wns2-par02p.notify.windows.com/w/?token=1"}, t)
        self.assertEqual(json.loads((self.data / "users/push1/push.json").read_text()), [])
        self.assertEqual(self.call("GET", "/sw.js")[0], 200)  # no token: the browser fetches these itself
        self.assertEqual(self.call("GET", "/manifest.webmanifest")[0], 200)
        self.assertEqual(self.call("POST", "/api/push/subscribe", {"endpoint": ep})[0], 403)

    def test_push_ends_with_the_sign_in(self):
        """A device that signs out, or loses its sign-in to a new PIN, gets no more notifications."""
        a = self.join("push2")
        b = self.call("POST", "/api/login", {"user": "push2", "pin": "246810"})[1]["token"]
        self.call("POST", "/api/push/subscribe", {"endpoint": "https://fcm.googleapis.com/fcm/send/a"}, a)
        self.call("POST", "/api/push/subscribe", {"endpoint": "https://fcm.googleapis.com/fcm/send/b"}, b)
        script = r"""
import json, sys, time
sys.path.insert(0, sys.argv[1])
import server
sent = []
server.send_push = lambda s: sent.append(s["endpoint"][-1]) or True
u = server.user_state("push2"); u["seen"] = {}
server.notify(u); time.sleep(.5)
print(json.dumps(sent))
"""
        notify = lambda: json.loads(subprocess.run([sys.executable, "-c", script, str(REPO)], env=self.env, capture_output=True,
                                                   text=True, check=True).stdout)
        self.assertEqual(sorted(notify()), ["a", "b"])
        self.call("POST", "/api/logout", token=b)
        self.assertEqual(notify(), ["a"])
        self.assertEqual(self.call("POST", "/api/pin", {"old": "246810", "new": "135790"}, a)[0], 200)  # every device signed out
        self.assertEqual(notify(), [])

    def test_push_is_signed_and_sent(self):
        """A real push request against a stand-in push service, and its VAPID token checked with openssl."""
        script = r"""
import json, sys, threading
from http.server import BaseHTTPRequestHandler, HTTPServer
sys.path.insert(0, sys.argv[1])
import server
got, codes = [], [201, 410, 307]
class H(BaseHTTPRequestHandler):
    def do_POST(self):
        got.append(dict({k.lower(): v for k, v in self.headers.items()}, body=self.rfile.read(int(self.headers.get("Content-Length", 0))).decode(), path=self.path))
        self.send_response(codes.pop(0)); self.send_header("Location", "/elsewhere"); self.end_headers()
    do_GET = do_POST
    def log_message(self, *a): pass
srv = HTTPServer(("127.0.0.1", 0), H)
threading.Thread(target=srv.serve_forever, daemon=True).start()
sub = {"endpoint": f"http://127.0.0.1:{srv.server_port}/p", "origin": "https://kahpoo.example"}
print(json.dumps({"kept": [server.send_push(sub), server.send_push(sub), server.send_push(sub)], "got": got, "key": server.vapid_key()}))
"""
        out = json.loads(subprocess.run([sys.executable, "-c", script, str(REPO)], env=self.env, capture_output=True,
                                        text=True, check=True).stdout)
        self.assertEqual(out["kept"], [True, False, True])  # 410 Gone: forget that device
        self.assertEqual([g["path"] for g in out["got"]], ["/p", "/p", "/p"])  # a redirect is not followed
        h = out["got"][0]
        self.assertEqual((h["ttl"], h["body"]), ("86400", ""))  # no payload: nothing private leaves the house
        token, k = h["authorization"][len("vapid t="):].split(", k=")
        self.assertEqual(k, out["key"])
        head, claims, sig = token.split(".")
        claims = json.loads(base64.urlsafe_b64decode(claims + "=="))
        self.assertEqual((claims["aud"], claims["sub"]), (f"http://127.0.0.1:{h['host'].split(':')[1]}", "https://kahpoo.example"))
        raw = base64.urlsafe_b64decode(sig + "==")
        def der_int(b):
            b = b.lstrip(b"\0")
            b = b"\0" + b if b[0] & 0x80 else b
            return b"\x02" + bytes([len(b)]) + b
        r, s = der_int(raw[:32]), der_int(raw[32:])
        with tempfile.TemporaryDirectory() as d:
            d = Path(d)
            (d / "sig").write_bytes(b"\x30" + bytes([len(r + s)]) + r + s)
            (d / "msg").write_text(head + "." + token.split(".")[1])
            spki = bytes.fromhex("3059301306072a8648ce3d020106082a8648ce3d030107034200") + base64.urlsafe_b64decode(k + "=")
            (d / "pub.der").write_bytes(spki)
            subprocess.run(["openssl", "pkey", "-pubin", "-inform", "DER", "-in", d / "pub.der", "-out", d / "pub.pem"], check=True)
            v = subprocess.run(["openssl", "dgst", "-sha256", "-verify", d / "pub.pem", "-signature", d / "sig", d / "msg"],
                               capture_output=True, text=True)
        self.assertIn("Verified OK", v.stdout)

    def test_owner_manages_people(self):
        boss, other = self.join("boss1"), self.join("plain1")
        self.assertEqual(self.call("GET", "/api/admin/people", token=other)[0], 403)  # owners only
        self.assertEqual(self.call("POST", "/api/admin/invite", {"id": "x1", "new": True}, other)[0], 403)
        subprocess.run([sys.executable, str(REPO / "server.py"), "user", "boss1", "--owner"], env=self.env, check=True, capture_output=True)
        people = {p["id"]: p for p in self.call("GET", "/api/admin/people", token=boss)[1]["people"]}
        self.assertTrue(people["boss1"]["owner"] and people["boss1"]["joined"])  # the owner is in the list too
        self.assertEqual(self.call("POST", "/api/admin/invite", {"id": "Bad Id", "new": True}, boss), (400, {"error": "bad_id"}))
        self.assertEqual(self.call("POST", "/api/admin/invite", {"id": "boss1"}, boss), (400, {"error": "self"}))
        self.assertEqual(self.call("POST", "/api/admin/invite", {"id": "plain1", "new": True}, boss), (409, {"error": "taken"}))
        code, j = self.call("POST", "/api/admin/invite", {"id": "newbie", "name": "小新", "new": True}, boss)
        self.assertEqual(code, 200)
        t = j["link"].rsplit("t=", 1)[1]
        self.assertEqual(self.call("POST", "/api/setup", {"invite": t, "pin": "135790"})[0], 200)
        self.assertEqual(self.call("POST", "/api/admin/rename", {"id": "newbie", "name": "小新新"}, boss)[0], 200)
        self.assertIn({"id": "newbie", "name": "小新新"}, self.call("GET", "/api/people")[1]["people"])
        self.call("POST", "/api/admin/invite", {"id": "plain1"}, boss)  # re-invite: their devices are signed out
        self.assertEqual(self.call("GET", "/api/me", token=other)[0], 403)

    def test_stop(self):
        t = self.join("stopper")
        self.assertEqual(self.call("POST", "/api/send", {"text": "SLOW work"}, t)[0], 200)
        self.assertEqual(self.call("POST", "/api/send", {"text": "queued behind it"}, t)[0], 200)
        for _ in range(100):  # wait until the agent is actually running
            if "SLOW work" in self.log.read_text():
                break
            time.sleep(0.05)
        started = time.time()
        self.assertEqual(self.call("POST", "/api/stop", token=t)[0], 200)
        for _ in range(100):
            if not self.call("GET", "/api/messages?after=-1", token=t)[1]["busy"]:
                break
            time.sleep(0.05)
        self.assertLess(time.time() - started, 5)
        self.assertEqual(self.texts(t)[-3:], ["queued behind it", "(Stopped.)", "(Stopped.)"])
        self.assertIn("echo: after", self.say(t, "after")["messages"][-1]["text"])  # works normally again


if __name__ == "__main__":
    unittest.main()


class ClaudeAgentTest(KahpooTest):
    """The same server with AGENT=claude and a fake Claude Code."""
    @classmethod
    def setUpClass(cls):
        fake = FAKE.with_name("fake_claude.py")
        saved_token = {k: v for k, v in os.environ.items() if k == "CLAUDE_CODE_OAUTH_TOKEN"}
        fake.chmod(0o755)
        # CLAUDE_BIN too, or the real claude would run
        os.environ.update(AGENT="claude", CLAUDE_BIN=str(fake), CODEX_BIN="/nonexistent", OPENAI_API_KEY="sk-should-not-leak", CLAUDE_CODE_OAUTH_TOKEN="x")
        try:
            super().setUpClass()
        finally:
            for k in ("AGENT", "CLAUDE_BIN", "CODEX_BIN", "OPENAI_API_KEY", "CLAUDE_CODE_OAUTH_TOKEN"):
                os.environ.pop(k)
            os.environ.update(saved_token)

    def setUp(self):
        if not self._testMethodName.startswith("test_claude_"):
            self.skipTest("Codex-only test")

    def calls(self):
        return [json.loads(l) for l in self.log.read_text().splitlines()]

    def test_claude_threads_settings_and_isolation(self):
        t = self.join("cl")
        self.assertEqual(self.say(t, "first")["messages"][-1]["text"], "echo: first")
        self.say(t, "second")
        first, second = self.calls()[-2:]
        a = first["args"]
        self.assertNotIn("--resume", a)
        self.assertEqual(a[a.index("--permission-mode") + 1], "dontAsk")
        self.assertEqual(a[a.index("--setting-sources") + 1], "user")
        self.assertIn("--strict-mcp-config", a)
        self.assertNotIn("Workflow", a[a.index("--tools") + 1])
        ws = str(self.data.resolve() / "users/cl/workspace")
        s = json.loads(a[a.index("--settings") + 1])
        self.assertIn(f"Edit(/{ws}/**)", s["permissions"]["allow"])
        self.assertNotIn("Read", s["permissions"]["allow"])  # a bare Read would reach outside the workspace
        self.assertIn("WebFetch", s["permissions"]["deny"])
        self.assertTrue(s["sandbox"]["enabled"] and s["sandbox"]["failIfUnavailable"])
        self.assertFalse(s["sandbox"]["allowUnsandboxedCommands"])
        self.assertEqual(first["env"]["CLAUDE_CONFIG_DIR"], str(self.data.resolve() / "claude-home"))
        self.assertEqual(first["env"]["HOME"], os.environ["HOME"])  # the keychain login is found through it
        self.assertFalse({"OPENAI_API_KEY", "CLAUDE_CODE_OAUTH_TOKEN"} & set(first["env"]))
        session = second["args"][second["args"].index("--resume") + 1]
        self.assertTrue(session)
        self.assertNotIn("-i", second["args"])
        row = json.loads((self.data / "usage.jsonl").read_text().splitlines()[-1])
        self.assertEqual((row["input_tokens"], row["cached_input_tokens"], row["cost_usd"]), (1000, 900, 0.0123))
        self.assertEqual(row["limits"], {"primary": 4, "secondary": 10})

    def test_claude_skills_and_leftovers(self):
        shared = self.data / "codex-home/skills/poster"
        shared.mkdir(parents=True, exist_ok=True)
        (shared / "SKILL.md").write_text("---\nname: poster\n---\n")
        t = self.join("cs")
        skills = self.call("GET", "/api/skills", token=t)[1]["skills"]
        self.assertEqual([x["name"] for x in skills][:2], ["skill-creator", "poster"])  # no Codex system skill needed
        self.say(t, "MAKESKILL DIRTY", skill="skill-creator")
        c = self.calls()[-1]
        self.assertNotIn("skill-creator skill", c["prompt"])  # Claude has none: the note alone explains it
        self.assertIn("skills/<lowercase-name>/SKILL.md", c["prompt"])
        self.say(t, "next", skill="poster")
        c = self.calls()[-1]
        self.assertEqual(c["skills"], ["card-style", "poster"])
        self.assertTrue(c["clean"])  # what the agent left in .claude/ and CLAUDE.md is gone before the next job
        self.assertIn("use the poster skill", c["prompt"])
        self.assertNotIn("$poster", c["prompt"])

    def test_claude_errors_and_lost_session(self):
        t = self.join("ce")
        reply = self.say(t, "FAIL")["messages"][-1]["text"]
        self.assertNotIn("401", reply)  # Claude's own error text isn't for them
        self.say(t, "first")
        cid = self.call("GET", "/api/conversations", token=t)[1]["conversations"][0]["id"]
        old = json.loads((self.data / "users/ce/convs" / f"{cid}.json").read_text())["thread"]
        (self.data / "lost-threads.txt").write_text(old)
        reply = self.say(t, "second")["messages"][-1]["text"]
        self.assertTrue(reply.startswith("(I can no longer read"), reply)
        self.assertIn("echo: second", reply)

    def test_claude_zz_gate(self):  # runs last: the pause it causes is server-wide
        t = self.join("cg")
        self.say(t, "WARN")  # the weekly window passes 70%: everyone but the host pauses
        code, j = self.call("POST", "/api/send", {"text": "more"}, t)
        self.assertEqual((code, j.get("error")), (429, "paused"))
