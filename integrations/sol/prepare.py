"""Adapt the pinned MIT engine's data paths in an isolated build directory."""
from pathlib import Path
import sys
import shutil

root = Path(sys.argv[1]).resolve()
source = root / "src" / "FAPI"
replacements = {
    "bridge.py": [
        (
            "appData = Path(os.environ['APPDATA'])\n"
            "parent = appData / 'FunnyExecutor'\n"
            "oldParent = Path(__file__).resolve().parent\n\n"
            "if os.path.exists(oldParent / 'workspace'):\n"
            "    shutil.copytree(oldParent / 'workspace', appData / 'workspace')\n"
            "    shutil.rmtree(oldParent / 'workspace')",
            "parent = Path(os.environ['EXODUS_DATA_DIR'])\n"
            "oldParent = Path(__file__).resolve().parent",
        ),
        (
            'httpd = socketserver.ThreadingTCPServer(("127.0.0.1", port), Handler)',
            'socketserver.ThreadingTCPServer.allow_reuse_address = True\n'
            '    httpd = socketserver.ThreadingTCPServer(("127.0.0.1", port), Handler)',
        ),
    ],
    "offsets.py": [
        ("appData = Path(os.environ['APPDATA']+'\\\\FunnyExecutor')", "appData = Path(os.environ['EXODUS_DATA_DIR'])"),
        ("def silentExit():\n    input(\"Press ENTER to continue . . .\")\n    exit()", "def silentExit():\n    raise RuntimeError('Offsets indisponíveis para esta versão do Roblox')"),
        ("requests.get(f\"https://offsets.imtheo.lol/{version}/offsets.json\")", "requests.get(f\"https://offsets.imtheo.lol/{version}/offsets.json\", timeout=10)"),
        ("requests.get(f\"https://offsets.imtheo.lol/{version}/fflags.json\")", "requests.get(f\"https://offsets.imtheo.lol/{version}/fflags.json\", timeout=10)"),
    ],
}
for filename, changes in replacements.items():
    path = source / filename
    text = path.read_text(encoding="utf-8")
    for before, after in changes:
        if text.count(before) != 1:
            raise SystemExit(f"Unexpected {filename}: missing or repeated {before!r}")
        text = text.replace(before, after)
    path.write_text(text, encoding="utf-8")

# Apply the local security boundary before FAPI.__init__ starts the HTTP bridge.
shutil.copyfile(Path(__file__).with_name("bridge_security.py"), source / "exodus_security.py")
with (source / "bridge.py").open("a", encoding="utf-8") as bridge:
    bridge.write("\nfrom .exodus_security import harden\nharden(globals())\n")
