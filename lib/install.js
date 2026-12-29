import { constants } from "node:fs";
import { lstat, open, readdir } from "node:fs/promises";
import { join } from "node:path";
import { addLine, isLeftOut, kindOf, PAGE_MAX_BYTES, PAGES_MAX, removeLine } from "./pages.js";

const FOLDERS_MAX = 5000;

/** The pages below the folder, those nearest to the top first. Links to other places are never followed. */
export async function findPages(root) {
  const pages = [];
  const folders = [""];
  let more = false;
  for (let seen = 0; folders.length > 0 && !more; seen++) {
    if (seen === FOLDERS_MAX) { more = true; break; }
    const folder = folders.shift();
    const entries = await readdir(join(root, folder), { withFileTypes: true });
    for (const entry of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const path = folder ? `${folder}/${entry.name}` : entry.name;
      if (entry.isDirectory()) { if (!isLeftOut(entry.name)) folders.push(path); }
      else if (entry.isFile() && kindOf(path)) {
        if (pages.length === PAGES_MAX) { more = true; break; }
        pages.push(path);
      }
    }
  }
  return { pages, more };
}

/** Adds the line to every page, or takes it out. With "dryRun" no file changes. Answers with the paths of each outcome. */
export async function changePages(root, { app, site, remove = false, dryRun = false }) {
  const { pages, more } = await findPages(root);
  const result = { changed: [], there: [], unfit: [], failed: [], more };
  for (const path of pages) {
    try {
      result[await changePage(join(root, path), kindOf(path), { app, site, remove, dryRun })].push(path);
    } catch (error) {
      result.failed.push(`${path} (${error.code ?? error.message})`);
    }
  }
  return result;
}

async function changePage(file, kind, { app, site, remove, dryRun }) {
  const info = await lstat(file);
  if (!info.isFile() || info.size > PAGE_MAX_BYTES) return "unfit";
  // O_NOFOLLOW: the file may have become a link since we looked. Windows does not know this flag.
  const handle = await open(file, (dryRun ? constants.O_RDONLY : constants.O_RDWR) | (constants.O_NOFOLLOW ?? 0));
  try {
    const before = await handle.readFile();
    let text;
    // "ignoreBOM" keeps the mark at the start of some files, so it is still there afterwards.
    try { text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(before); } catch { return "unfit"; }
    const after = remove ? removeLine(text, app, site) : addLine(text, kind, app, site);
    if (after === "there" || after === "unfit") return after;
    if (after === "missing") return "there";
    if (!dryRun) {
      const bytes = Buffer.from(after, "utf8");
      await handle.write(bytes, 0, bytes.length, 0);
      await handle.truncate(bytes.length);
    }
    return "changed";
  } finally {
    await handle.close();
  }
}
