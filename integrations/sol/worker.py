"""JSON-line transport for the bundled, single-client Luau engine."""
import json
import os
import sys
import time
from pathlib import Path

# Keep third-party diagnostics off the protocol stream.
wire = sys.stdout
base = Path(os.environ["EXODUS_DATA_DIR"])
base.mkdir(parents=True, exist_ok=True)
sys.stderr = open(base / "engine.log", "a", encoding="utf-8", buffering=1)
sys.stdout = sys.stderr
import FAPI  # noqa: E402; imported only after the data path is available

executor = None

def current():
    global executor
    if executor is not None:
        try:
            if executor.sdk.mem.process_id == FAPI.checkProcessByName("RobloxPlayerBeta.exe"):
                return executor
        except Exception:
            pass
    executor = None
    if FAPI.robloxOpen():
        executor = FAPI.Executor()
    return executor

def dispatch(request):
    if not isinstance(request, dict):
        raise ValueError("Requisição JSON inválida")
    command = request.get("command")
    if command not in ("status", "attach", "execute"):
        raise ValueError("Comando desconhecido")
    if command == "status":
        # Status must not initialize a memory-writing SDK or fetch offsets.
        pid = FAPI.checkProcessByName("RobloxPlayerBeta.exe")
        if not pid:
            return {"pid": None, "attached": False}
        attached = executor is not None and executor.sdk.mem.process_id == pid and bool(executor.injected)
        return {"pid": pid, "attached": attached}
    instance = current()
    pid = request.get("pid")
    if type(pid) is not int or instance is None or instance.sdk.mem.process_id != pid:
        raise ValueError("Cliente Roblox não encontrado ou não selecionado")
    if command == "attach":
        instance.inject()
        deadline = time.monotonic() + 5
        while not instance.injected and time.monotonic() < deadline:
            time.sleep(0.05)
        if not instance.injected:
            raise RuntimeError("O motor não confirmou a conexão")
        return {"attached": True}
    if command == "execute":
        source = request.get("source")
        if not isinstance(source, str) or not source.strip() or len(source.encode("utf-8")) > 1024 * 1024:
            raise ValueError("Script inválido ou maior que 1 MiB")
        instance.execute(source)
        return {"accepted": True}
    raise ValueError("Comando desconhecido")

for line in sys.stdin:
    request = None
    try:
        request = json.loads(line)
        reply = {"id": request["id"], "ok": True, "value": dispatch(request)}
    except Exception as error:
        reply = {"id": request.get("id") if isinstance(request, dict) else None,
                 "ok": False, "error": str(error)}
        print("Engine request:", repr(error), file=sys.stderr)
    wire.write(json.dumps(reply, ensure_ascii=False) + "\n")
    wire.flush()
