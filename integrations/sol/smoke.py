"""Exercise the bundled worker and the real engine's file bridge without Roblox."""
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

worker = Path(sys.argv[1]).resolve()
source = Path(sys.argv[2]).resolve()
with tempfile.TemporaryDirectory(prefix="exodus-engine-") as temporary:
    root = Path(temporary)
    data = root / "data"
    env = dict(os.environ, EXODUS_DATA_DIR=str(data))
    process = subprocess.run(
        [str(worker)], input='{"id":1,"command":"status"}\n',
        text=True, capture_output=True, timeout=60, env=env, check=True,
    )
    response = json.loads(process.stdout.strip())
    assert response == {"id": 1, "ok": True, "value": {"pid": None, "attached": False}}, response

    script = """
import base64
from FAPI.bridge import recvMethod
assert recvMethod('makefolder', [b'created/subfolder']) == b'ok'
assert recvMethod('writefile', [b'created/subfolder/example.txt', base64.b64encode(b'persisted')]) == b'ok'
assert recvMethod('readfile', [b'created/subfolder/example.txt']) == base64.b64encode(b'persisted')
assert recvMethod('writefile', [b'../escape.txt', base64.b64encode(b'bad')]) == b'bad request'
"""
    subprocess.run(
        [sys.executable, "-c", script], check=True, timeout=30,
        env=dict(env, PYTHONPATH=str(source / "src")),
    )
    assert (data / "workspace/created/subfolder/example.txt").read_bytes() == b"persisted"
    assert not (root / "escape.txt").exists()
print("Engine worker and workspace bridge: OK")
