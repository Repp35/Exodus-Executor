"""Security boundary for the pinned Sol HTTP/file bridge.

This rejects browser-originated traffic, DNS rebinding, oversized requests and
unsafe Windows paths. It is not a sandbox for untrusted Luau or local programs.
"""
import re
from pathlib import Path, PureWindowsPath

MAX_BODY = 2 * 1024 * 1024
RESERVED = {"con", "prn", "aux", "nul", *(f"com{i}" for i in range(1, 10)),
            *(f"lpt{i}" for i in range(1, 10))}


def safe_path(root, raw):
    try:
        text = raw.decode("utf-8")
        path = PureWindowsPath(text)
        if not text or path.drive or path.root or path.is_absolute():
            return None
        for part in text.replace("\\", "/").split("/"):
            if (part in ("", ".", "..") or part.endswith((".", " "))
                    or any(ord(char) < 32 or char in ':*?"<>|' for char in part)
                    or part.split(".")[0].lower() in RESERVED):
                return None
        # Reject symlinks and junctions as well as resolved traversal.
        target = Path(root)
        if target.is_symlink() or getattr(target, "is_junction", lambda: False)():
            return None
        root = target.resolve()
        for part in path.parts:
            target = target / part
            if target.is_symlink() or getattr(target, "is_junction", lambda: False)():
                return None
        target = target.resolve()
        target.relative_to(root)
        return target if target != root else None
    except (OSError, UnicodeError, ValueError, RuntimeError):
        return None


def harden(namespace):
    namespace["resolvePath"] = lambda raw: safe_path(namespace["workspaceRoot"], raw)
    # Importing the engine must not download and cache third-party scripts.
    namespace["synSaveInstancePrewarm"] = lambda: None

    def cleanup_assets():
        # A modified manifest must never become an arbitrary file-deletion list.
        content = namespace["robloxContentDir"]()
        if content is None:
            return
        content = Path(content).resolve()
        for value in namespace["assetManifestRead"]():
            try:
                path = Path(value)
                if (path.parent.resolve() == content and not path.is_symlink()
                        and re.fullmatch(r"[0-9a-f]{40}(?:\.[A-Za-z0-9]+)?", path.name)):
                    path.unlink(missing_ok=True)
            except (OSError, ValueError):
                pass
        namespace["assetManifestWrite"]([])

    namespace["cleanupCustomAssets"] = cleanup_assets
    handler = namespace["Handler"]
    original_get = handler.do_GET
    allowed_hosts = {f"127.0.0.1:{namespace['port']}"}

    def allowed(self):
        # Native Roblox requests have no browser Origin or Fetch Metadata.
        # Host is also checked so DNS rebinding cannot reach this listener.
        if (self.client_address[0] != "127.0.0.1"
                or self.headers.get_all("Host", []) not in [[host] for host in allowed_hosts]
                or self.headers.get("Origin") is not None
                or any(key.lower().startswith("sec-fetch-") for key in self.headers)):
            self.send_error(403)
            return False
        return True

    def setup(self):
        super(handler, self).setup()
        self.connection.settimeout(10)

    def get(self):
        if allowed(self):
            original_get(self)

    def post(self):
        if not allowed(self):
            return
        sizes = self.headers.get_all("Content-Length", [])
        if self.headers.get("Transfer-Encoding") is not None or len(sizes) != 1 or not sizes[0].isascii() or not sizes[0].isdigit():
            self.send_error(400)
            return
        size = int(sizes[0])
        if not 0 < size <= MAX_BODY:
            self.send_error(413)
            return
        body = self.rfile.read(size)
        if len(body) != size:
            self.send_error(400)
            return
        try:
            method, *args = body.split(b"\n")
            response = namespace["recvMethod"](method.decode("ascii"), args)
        except (UnicodeError, ValueError, IndexError, OSError):
            self.send_error(400)
            return
        self.send_response(200)
        self.send_header("Content-Type", "text/plain")
        self.send_header("Content-Length", str(len(response)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(response)

    handler.setup = setup
    handler.do_GET = get
    handler.do_POST = post
