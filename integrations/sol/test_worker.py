"""Protocol contract test without a Roblox process or third-party dependencies."""
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

with tempfile.TemporaryDirectory() as temporary:
    root = Path(temporary)
    (root / "FAPI.py").write_text('''
def checkProcessByName(name): return 42

def robloxOpen(): return True

class Memory: process_id = 42
class SDK: mem = Memory()
class Executor:
    def __init__(self): self.sdk = SDK(); self.injected = False
    def inject(self): self.injected = True
    def execute(self, source):
        if not self.injected: raise ValueError("not attached")
''', encoding="utf-8")
    env = dict(os.environ, EXODUS_DATA_DIR=str(root / "data"), PYTHONPATH=str(root))
    requests = [
        {"id": 1, "command": "status"},
        {"id": 2, "command": "attach", "pid": 42},
        {"id": 3, "command": "execute", "pid": 42, "source": "print(1)"},
        {"id": 4, "command": "execute", "pid": 41, "source": "print(1)"},
    ]
    result = subprocess.run(
        [sys.executable, str(Path(__file__).with_name("worker.py"))],
        input="".join(json.dumps(row) + "\n" for row in requests),
        text=True, capture_output=True, env=env, timeout=10, check=True,
    )
    rows = [json.loads(row) for row in result.stdout.splitlines()]
    assert [row["id"] for row in rows] == [1, 2, 3, 4]
    assert rows[0]["value"] == {"pid": 42, "attached": False}
    assert rows[1]["value"] == {"attached": True}
    assert rows[2]["value"] == {"accepted": True}
    assert rows[3]["ok"] is False
    assert (root / "data" / "engine.log").is_file()
print("Worker protocol: OK")
