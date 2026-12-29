import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { dirname, join, parse } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

// The command as a user starts it, in real folders.

const PROGRAM = fileURLToPath(new URL("../bin/pixelguard-sdk.js", import.meta.url));
const APP = "https://pixelguard.example";
const SITE = `-${"k".repeat(42)}`; // A token can begin with "-".
const LINE = `<script async src="${APP}/sdk/v1.js" data-site="${SITE}"></script>`;
const PAGE = "<html>\n<head>\n<title>A</title>\n</head>\n<body></body>\n</html>\n";
const WITH_LINE = PAGE.replace("</head>", `${LINE}\n</head>`);

let base;
before(async () => { base = await realpath(await mkdtemp(join(tmpdir(), "pixelguard-sdk-"))); });
after(() => rm(base, { recursive: true, force: true }));

async function website(name, files) {
  const root = join(base, name);
  for (const [path, content] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), content);
  }
  return { root, read: (path) => readFile(join(root, path), "utf8") };
}
async function run(cwd, ...args) {
  try {
    const { stdout, stderr } = await promisify(execFile)(process.execPath, [PROGRAM, ...args], { cwd });
    return { code: 0, stdout, stderr };
  } catch (error) {
    return { code: error.code, stdout: error.stdout, stderr: error.stderr };
  }
}
const RIGHT = [`--app=${APP}`, `--site=${SITE}`];

test("adds the line to every page, once, and takes it out again", async () => {
  const site = await website("bakery", {
    "index.html": PAGE, "blog/index.html": PAGE, "blog/deep/er/post.html": PAGE, "style.css": "a{}", "part.html": "<p>no head</p>",
    "node_modules/x/index.html": PAGE, "dist/index.html": PAGE, ".cache/index.html": PAGE,
  });
  const look = await run(site.root, ...RIGHT, "--dry-run");
  assert.match(look.stdout, /Nothing was changed\.[^]*would be added to 3 pages/);
  assert.equal(await site.read("index.html"), PAGE);

  const first = await run(site.root, ...RIGHT);
  assert.equal(first.code, 0, first.stderr);
  assert.match(first.stdout, /added to 3 pages:\n {2}index\.html\n {2}blog\/index\.html\n {2}blog\/deep\/er\/post\.html\n[^]*1 page left as before[^]*part\.html[^]*Verify website/);
  for (const path of ["index.html", "blog/index.html", "blog/deep/er/post.html"]) assert.equal(await site.read(path), WITH_LINE, path);
  for (const path of ["node_modules/x/index.html", "dist/index.html", ".cache/index.html"]) assert.equal(await site.read(path), PAGE, path);

  const second = await run(site.root, ...RIGHT);
  assert.deepEqual([second.code, /3 pages had the line already/.test(second.stdout), await site.read("index.html")], [0, true, WITH_LINE]);

  const out = await run(site.root, ...RIGHT, "--remove");
  assert.deepEqual([out.code, /taken out of 3 pages/.test(out.stdout), await site.read("blog/deep/er/post.html")], [0, true, PAGE]);
});

test("changes a Next.js layout, and says how to do it by hand when there is no page", async () => {
  const next = await website("next", { "package.json": "{}", "src/app/layout.tsx": "<html>\n  <body>{children}</body>\n</html>" });
  assert.equal((await run(next.root, ...RIGHT)).code, 0);
  assert.equal(await next.read("src/app/layout.tsx"), `<html>\n  <head>${LINE}</head>\n  <body>{children}</body>\n</html>`);

  const php = await website("php", { "index.php": "<head></head>" });
  const answer = await run(php.root, ...RIGHT);
  assert.equal(answer.code, 1);
  assert.ok(answer.stderr.includes(LINE) && answer.stderr.includes("nothing was changed"));
  assert.equal(await php.read("index.php"), "<head></head>");
});

test("never runs in the folder of the user, above it, or where no home page is", async () => {
  for (const folder of [homedir(), dirname(homedir()), parse(homedir()).root]) {
    const answer = await run(folder, ...RIGHT, "--dry-run");
    assert.deepEqual([answer.code, /not the folder of a website/.test(answer.stderr)], [1, true], folder);
  }
  const downloads = await website("downloads", { "saved.html": PAGE, "a/b/index.html": PAGE });
  assert.equal((await run(downloads.root, ...RIGHT)).code, 1);
  assert.equal(await downloads.read("saved.html"), PAGE);
});

test("never leaves the folder through a link", async (context) => {
  const outside = await website("outside", { "index.html": PAGE });
  const site = await website("linked", { "index.html": PAGE });
  await symlink(outside.root, join(site.root, "other"), "junction");
  try { await symlink(join(outside.root, "index.html"), join(site.root, "copy.html"), "file"); } catch { context.diagnostic("Windows does not allow file links here."); }
  assert.equal((await run(site.root, ...RIGHT)).code, 0);
  assert.deepEqual([await site.read("index.html"), await outside.read("index.html")], [WITH_LINE, PAGE]);
});

test("a file in another encoding or a huge one stays byte for byte", async () => {
  const site = await website("old", { "index.html": PAGE, "latin.html": Buffer.from([...Buffer.from("<head>"), 0xe9, ...Buffer.from("</head>")]), "huge.html": `<head></head>${"x".repeat(1024 * 1024)}` });
  const before = [await readFile(join(site.root, "latin.html")), await readFile(join(site.root, "huge.html"))];
  const answer = await run(site.root, ...RIGHT);
  assert.match(answer.stdout, /added to 1 page:[^]*2 pages left as before/);
  assert.deepEqual([await readFile(join(site.root, "latin.html")), await readFile(join(site.root, "huge.html"))], before);
});

test("wrong options change nothing", async () => {
  const site = await website("wrong", { "index.html": PAGE });
  for (const args of [[], [RIGHT[0]], [RIGHT[1]], ["--app=http://pixelguard.example", RIGHT[1]], [RIGHT[0], "--site=short"], [...RIGHT, "--delete"], [...RIGHT, "extra"]]) {
    const answer = await run(site.root, ...args);
    assert.equal(answer.code, 1, args.join(" "));
    assert.ok(answer.stderr.length > 0);
  }
  assert.equal(await site.read("index.html"), PAGE);
  assert.deepEqual(await readdir(site.root), ["index.html"]);
  assert.match((await run(site.root, "--help")).stdout, /--app=https:\/\/your-pixelguard-address --site=YOUR_TOKEN/);
  assert.match((await run(site.root, "--version")).stdout, /^\d+\.\d+\.\d+\n$/);
});
