"""Adapt the pinned MIT engine's data paths in an isolated build directory."""
from pathlib import Path
import sys

root = Path(sys.argv[1]).resolve()
source = root / "src" / "FAPI"
replacements = {
    "bridge.py": [
        ("parent = appData / 'FunnyExecutor'", "parent = Path(os.environ['EXODUS_DATA_DIR'])"),
        ("if os.path.exists(oldParent / 'workspace'):", "if False and os.path.exists(oldParent / 'workspace'):"),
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
