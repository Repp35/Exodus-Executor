"""Regression tests for HTTP isolation, file confinement and manifest cleanup."""
import http.client
import json
import socketserver
import tempfile
import threading
import unittest
from email.message import Message
from http.server import BaseHTTPRequestHandler
from pathlib import Path

from bridge_security import MAX_BODY, harden, safe_path


class SecurityTests(unittest.TestCase):
    def test_paths_are_confined_and_windows_aliases_are_rejected(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            self.assertEqual(safe_path(root, b"created/sub/file.txt"), root / "created/sub/file.txt")
            self.assertEqual(safe_path(root, b"created\\sub\\file.txt"), root / "created/sub/file.txt")
            for path in [b"", b".", b"..", b"../escape.txt", b"C:escape.txt", b"C:\\escape",
                         b"/escape", b"\\server\\file", b"file.txt:payload.exe", b"NUL.txt",
                         b"COM1", b"a/../b", b"a./file", b"a /file", b"\xff"]:
                self.assertIsNone(safe_path(root, path), path)

    @unittest.skipUnless(hasattr(Path, "symlink_to"), "symlinks unavailable")
    def test_symlink_cannot_redirect_file_access(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            (root / "workspace").mkdir()
            (root / "outside").mkdir()
            try:
                (root / "workspace/link").symlink_to(root / "outside", target_is_directory=True)
            except OSError:
                self.skipTest("symlink privilege unavailable")
            self.assertIsNone(safe_path(root / "workspace", b"link/file.txt"))

    def test_http_rejects_browser_and_rebinding_requests_before_dispatch(self):
        calls = []

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def do_GET(self):
                self.send_response(200)
                self.end_headers()

        with tempfile.TemporaryDirectory() as temporary:
            namespace = {"workspaceRoot": Path(temporary), "Handler": Handler,
                         "assetManifestRead": lambda: [], "assetManifestWrite": lambda paths: None,
                         "robloxContentDir": lambda: None,
                         "recvMethod": lambda method, args: calls.append((method, args)) or b"ok"}
            with socketserver.ThreadingTCPServer(("127.0.0.1", 0), Handler) as server:
                namespace["port"] = server.server_address[1]
                harden(namespace)
                thread = threading.Thread(target=server.serve_forever, daemon=True)
                thread.start()

                def request(headers=None, body=b"writefile\nexample.txt\nZGF0YQ==", method="POST"):
                    conn = http.client.HTTPConnection(*server.server_address, timeout=3)
                    conn.request(method, "/", body=body, headers=headers or {})
                    response = conn.getresponse()
                    response.read()
                    conn.close()
                    return response.status

                try:
                    for headers in [{"Origin": "https://evil.example"}, {"Origin": "null"},
                                    {"Sec-Fetch-Site": "cross-site"}, {"Host": "evil.example"},
                                    {"Host": "127.0.0.1"}]:
                        self.assertEqual(request(headers), 403)
                    self.assertEqual(calls, [])
                    self.assertEqual(request({"Content-Length": str(MAX_BODY + 1)}), 413)
                    self.assertEqual(request({"Content-Length": "-1"}), 400)
                    self.assertEqual(request({"Transfer-Encoding": "chunked"}), 400)
                    self.assertEqual(request(body=b"\xff\n"), 400)
                    self.assertEqual(calls, [])
                    self.assertEqual(request(), 200)
                    self.assertEqual(calls, [("writefile", [b"example.txt", b"ZGF0YQ=="])])
                    self.assertEqual(request({"Origin": "https://evil.example"}, method="GET"), 403)
                    self.assertEqual(request(method="GET"), 200)
                finally:
                    server.shutdown()
                    thread.join()

    def test_forged_cleanup_manifest_cannot_delete_unrelated_files(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            content = root / "content"
            content.mkdir()
            outside = root / "important.txt"
            outside.write_text("keep")
            ordinary = content / "important.txt"
            ordinary.write_text("keep")
            generated = content / ("a" * 40 + ".png")
            generated.write_text("asset")
            class Handler(BaseHTTPRequestHandler):
                def do_GET(self):
                    pass
            namespace = {"workspaceRoot": root, "Handler": Handler, "port": 9475,
                         "robloxContentDir": lambda: content,
                         "assetManifestRead": lambda: [str(outside), str(ordinary), str(generated)],
                         "assetManifestWrite": lambda paths: None}
            harden(namespace)
            namespace["cleanupCustomAssets"]()
            self.assertTrue(outside.exists())
            self.assertTrue(ordinary.exists())
            self.assertFalse(generated.exists())


if __name__ == "__main__":
    unittest.main()
