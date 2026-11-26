import { mkdir, writeFile, realpath } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { SOURCE_FILES } from "./release-files.js";
import { SOURCE_ROOT, safeRead, isAllowedOutput, canonicalOutput, validateInputs, listFiles } from "./build-release.js";

export async function exportSource(output) {
  output = await canonicalOutput(resolve(output));
  if (!isAllowedOutput(await realpath(SOURCE_ROOT), output)) throw new Error("Choose a fresh external or dist child directory");
  const { version } = await validateInputs(SOURCE_ROOT);
  const files = await Promise.all(SOURCE_FILES.map(async name => [name, await safeRead(SOURCE_ROOT, name)]));
  await mkdir(output); // Never replace an existing source snapshot.
  for (const [name, data] of files) {
    await mkdir(dirname(resolve(output, name)), { recursive: true });
    await writeFile(resolve(output, name), data, { flag: "wx" });
  }
  if (JSON.stringify(await listFiles(output)) !== JSON.stringify(SOURCE_FILES)) throw new Error("Export inventory mismatch");
  return { output, files: files.length, version, status: "unpublished-candidate" };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 3) throw new Error("Usage: node scripts/export-source.js <fresh directory>");
  console.log(JSON.stringify(await exportSource(process.argv[2]), null, 2));
}
