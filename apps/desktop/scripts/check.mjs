import { readdir, readFile, access } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const root = fileURLToPath(new URL("../", import.meta.url));
const repository = fileURLToPath(new URL("../../../", import.meta.url));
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
let links = 0;
async function checkLinks(file) {
  const content = await readFile(file, "utf8");
  const targets = [
    ...content.matchAll(/\]\(([^\s)]+)\)/g),
    ...content.matchAll(/<(?:img|a)\b[^>]*\b(?:src|href)="([^"]+)"/g),
  ];
  for (const [, target] of targets) {
    if (/^(?:[a-z][a-z\d+.-]*:|#)/i.test(target)) continue;
    const path = decodeURIComponent(target.split(/[?#]/)[0]);
    if (!path) continue;
    await access(resolve(dirname(file), path)).catch(() => {
      throw new Error(`Link local inexistente em ${file}: ${target}`);
    });
    links++;
  }
}
async function checkMarkdown(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = join(directory, entry.name);
    if (entry.isDirectory()) { await checkMarkdown(file); continue; }
    if (entry.name.endsWith(".md")) await checkLinks(file);
  }
}
await checkMarkdown(join(repository, "docs"));
await checkMarkdown(join(repository, "integrations"));
await checkLinks(join(repository, "README.md"));
console.log(`${checked} arquivos JS válidos; JSON, referências HTML e ${links} links locais verificados.`);
