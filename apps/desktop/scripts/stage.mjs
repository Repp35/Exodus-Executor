import { cpSync, mkdirSync, rmSync, readFileSync, writeFileSync } from "node:fs";

const frontend = new URL("../frontend/", import.meta.url);
const dist = new URL("../dist/", import.meta.url);

for (const [source, target, global] of [
  ["ui/settings/preferences.json", "ui/settings/generated.js", "ExodusUIManifest"],
  ["app/preferences.json", "app/settings/generated.js", "ExodusExecutorManifest"],
]) {
  const manifest = JSON.parse(readFileSync(new URL(source, frontend), "utf8"));
  writeFileSync(new URL(target, frontend),
    "window." + global + " = " + JSON.stringify(manifest, null, 2) + ";\n");
}

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);
cpSync(frontend, dist, { recursive: true });
