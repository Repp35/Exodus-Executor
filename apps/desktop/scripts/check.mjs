import { readdir, readFile, access } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const root = fileURLToPath(new URL("../", import.meta.url));
let checked = 0;
async function walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (["vendor", "assets"].includes(entry.name)) continue;
    const file = join(directory, entry.name);
    if (entry.isDirectory()) await walk(file);
    else if (/\.(?:js|mjs)$/.test(entry.name)) {
      const result = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
      if (result.status !== 0) throw new Error(result.stderr || `Falha ao validar ${file}`);
      checked++;
    } else if (entry.name.endsWith(".json")) JSON.parse(await readFile(file, "utf8"));
  }
}
for (const directory of ["frontend", "scripts", "tests"]) await walk(join(root, directory));
for (const file of ["index.html", "demo.html"]) {
  const html = await readFile(join(root, "frontend", file), "utf8");
  for (const [, asset] of html.matchAll(/(?:src|href)="([^"#]+)"/g)) {
    if (!/^https?:/.test(asset)) await access(join(root, "frontend", asset));
  }
}
console.log(`${checked} arquivos JS válidos; JSON e referências HTML verificados.`);
