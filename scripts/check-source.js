import { readFile } from "node:fs/promises";
import { SOURCE_FILES } from "./release-files.js";
import { SOURCE_ROOT, listFiles, safeRead, scanCredentials, validateInputs } from "./build-release.js";
for (const file of SOURCE_FILES) {
  const data = await safeRead(SOURCE_ROOT, file);
  if (!/\.(png|ttf)$/.test(file)) scanCredentials(data.toString("utf8"), file);
}
const pkg = JSON.parse(await readFile(new URL("../package.json",import.meta.url), "utf8"));
const result = await validateInputs(SOURCE_ROOT);
if (pkg.version !== result.version || pkg.license !== "UNLICENSED" || pkg.dependencies || pkg.devDependencies) throw new Error("Package metadata mismatch");
console.log(`Validated ${SOURCE_FILES.length} exported source files and ${result.files.length} production files; version ${result.version}.`);

if (process.argv.includes("--isolated") && JSON.stringify(await listFiles(SOURCE_ROOT, "", [".git", "dist", "coverage"])) !== JSON.stringify(SOURCE_FILES)) throw new Error("Unexpected public-source files");
