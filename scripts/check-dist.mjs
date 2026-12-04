import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const distRoot = fileURLToPath(
  new URL("../src/dist/atlas/browser/", import.meta.url),
);
const privateName =
  /^(?:private|travelatlas-backup-.*\.json$)|\.backup\.json$/i;
const privateKeys = new Set([
  "records",
  "lodging",
  "accommodation",
  "privateNote",
  "note",
]);

function checkKeys(value, filename, keys = []) {
  if (typeof value !== "object" || value === null) return;
  for (const [key, item] of Object.entries(value)) {
    // These public schema fields describe schedule or stop details.
    const publicNote =
      key === "note" &&
      typeof item === "string" &&
      /^\d+$/.test(keys[0]) &&
      ((keys.length === 2 &&
        keys[1] === "hours" &&
        /^(?:data\/)?[^/]+\/places\.json$/.test(filename)) ||
        (keys.length === 3 &&
          /^\d+$/.test(keys[2]) &&
          ((keys[1] === "stops" &&
            /^(?:data\/)?[^/]+\/routes\.json$/.test(filename)) ||
            (keys[1] === "exceptions" &&
              /^(?:data\/)?[^/]+\/events\.json$/.test(filename)))));
    assert(
      !privateKeys.has(key) || publicNote,
      `${filename}: forbidden private key ${[...keys, key].join(".")}`,
    );
    checkKeys(item, filename, [...keys, key]);
  }
}

export async function checkPublicFiles(root, dataOnly = false) {
  async function scan(dir, prefix = "") {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const filename = prefix + entry.name;
      assert(
        !privateName.test(entry.name),
        `forbidden private filename: ${filename}`,
      );
      assert(!entry.isSymbolicLink(), `unexpected symbolic link: ${filename}`);
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await scan(fullPath, filename + "/");
      } else if (
        (!dataOnly || filename.startsWith("data/")) &&
        /\.(?:geo)?json$/i.test(filename)
      ) {
        const content = await readFile(fullPath, "utf8");
        let data;
        try {
          data = JSON.parse(content);
        } catch {
          throw new Error(`${filename}: invalid public JSON`);
        }
        checkKeys(data, filename);
      }
    }
  }
  await scan(root);
}

export async function checkDist(root = distRoot) {
  // A missing or empty output directory should never be reported as a clean build.
  await readFile(path.join(root, "data", "index.json"));
  await checkPublicFiles(root, false);
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  await checkDist();
  console.log(
    "Atlas build contains no forbidden private filenames or public data keys.",
  );
}
