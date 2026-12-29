// Which files of a website are pages, and where the line goes. Text work only: nothing here reads or writes a file.

export const SCRIPT_PATH = "/sdk/v1.js";
export const PAGES_MAX = 500;
export const PAGE_MAX_BYTES = 1024 * 1024;

/** Copies made by a tool, code of others, tests, and emails, where a script has no place. Folders that begin with a dot are left out too. */
const LEFT_OUT = new Set([
  "node_modules", "bower_components", "vendor", "dist", "build", "out", "coverage",
  "test", "tests", "__tests__", "spec", "e2e", "cypress", "fixtures", "__fixtures__", "email", "emails",
]);

export const isLeftOut = (folder) => folder.startsWith(".") || LEFT_OUT.has(folder.toLowerCase());

/** The one file that every page of a Next.js project goes through: "app/layout" or, in older projects, "pages/_document". */
const NEXT_LAYOUT = /^(src\/)?(app\/layout|pages\/_document)\.(tsx|jsx|js)$/;

/** "html", "next" or null. The path is seen from the folder of the website, with "/" between the names. */
export function kindOf(path) {
  if (/\.html?$/i.test(path)) return "html";
  return NEXT_LAYOUT.test(path) ? "next" : null;
}

export const sdkLine = (app, site) => `<script async src="${app}${SCRIPT_PATH}" data-site="${site}"></script>`;

/** The address without its end, or null. Without a certificate only this computer is allowed, for a test. */
export function readApp(text) {
  let url;
  try { url = new URL(text); } catch { return null; }
  const local = ["localhost", "127.0.0.1"].includes(url.hostname);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && local)) return null;
  return url.username || url.password || url.search || url.hash || url.pathname !== "/" ? null : url.origin;
}

export const isSite = (text) => /^[\w-]{43}$/.test(text);

const hasLine = (text, app, site) => text.includes(app + SCRIPT_PATH) && [`data-site="${site}"`, `data-site='${site}'`].some((mark) => text.includes(mark));

/**
 * Puts the line just before the end of the head. Everything else stays as it was. Answers with the new text, or with "there" when the page
 * has the line already, or "unfit" when it has no head. A line for another project stays, because a website can belong to two projects.
 */
export function addLine(text, kind, app, site) {
  if (hasLine(text, app, site)) return "there";
  const line = sdkLine(app, site);
  const end = kind === "html" ? findHeadEnd(text) : findJsxHeadEnd(text);
  if (end >= 0) return insertBefore(text, end, line);
  if (kind !== "next") return "unfit";
  // Next.js needs no head of its own. Then the line gets one, before the body.
  const body = onlyMatch(text, /<body[\s>]/g);
  return body >= 0 && onlyMatch(text, /<html[\s>]/g) >= 0 && !/<head[\s/>]/i.test(text) ? insertBefore(text, body, `<head>${line}</head>`) : "unfit";
}

/** Takes the line out again, together with the line of the file when it has that for itself. "missing" when it is not there. */
export function removeLine(text, app, site) {
  const line = sdkLine(app, site);
  let result = text;
  for (const added of [`<head>${line}</head>`, line]) {
    for (let at = result.indexOf(added); at >= 0; at = result.indexOf(added)) {
      const lineStart = result.lastIndexOf("\n", at - 1) + 1;
      const rest = /^[ \t]*\r?\n/.exec(result.slice(at + added.length))?.[0];
      const alone = rest !== undefined && result.slice(lineStart, at).trim() === "";
      result = alone ? result.slice(0, lineStart) + result.slice(at + added.length + rest.length) : result.slice(0, at) + result.slice(at + added.length);
    }
  }
  return result === text ? "missing" : result;
}

/** A website has a home page near the top. Without one, this is probably the wrong folder, for example the home folder of the user. */
export const hasHomePage = (paths) => paths.some((path) => /^([^/]+\/)?(index\.html?|app\.html)$/i.test(path) || kindOf(path) === "next");

function insertBefore(text, end, added) {
  const lineStart = text.lastIndexOf("\n", end - 1) + 1;
  const indentation = text.slice(lineStart, end);
  // When the next part has a line of its own, so does ours. In a file without line breaks it gets none.
  const own = lineStart > 0 && /^[ \t]*$/.test(indentation);
  const lineEnd = text[lineStart - 2] === "\r" ? "\r\n" : "\n";
  return text.slice(0, end) + added + (own ? lineEnd + indentation : "") + text.slice(end);
}

/** The position of the real "</head>", not of one in a comment or in a script. */
export function findHeadEnd(html) {
  const mark = /<!--|<\/head[\s>]|<body[\s>]|<(script|style|title|noscript|template)[\s>]/gi;
  for (let found = mark.exec(html); found; found = mark.exec(html)) {
    const text = found[0].toLowerCase();
    if (text.startsWith("</head")) return found.index;
    if (text.startsWith("<body")) return -1;
    const close = text === "<!--" ? /-->/g : new RegExp(`</${found[1]}[\\s>]`, "gi");
    close.lastIndex = mark.lastIndex;
    if (!close.exec(html)) return -1;
    mark.lastIndex = close.lastIndex;
  }
  return -1;
}

/** "</head>" in a layout, or "</Head>" in "pages/_document". With two of them nobody can say which one is right. */
const findJsxHeadEnd = (text) => onlyMatch(text, /<\/head\s*>/gi);

function onlyMatch(text, pattern) {
  const found = [...text.matchAll(pattern)];
  return found.length === 1 ? found[0].index : -1;
}
