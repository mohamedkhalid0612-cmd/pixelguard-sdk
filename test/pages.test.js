import assert from "node:assert/strict";
import { test } from "node:test";
import { addLine, hasHomePage, isSite, kindOf, readApp, removeLine, sdkLine } from "../lib/pages.js";

const APP = "https://pixelguard.example";
const SITE = "a".repeat(20) + "_-" + "Z9".repeat(10) + "b";
const LINE = `<script async src="${APP}/sdk/v1.js" data-site="${SITE}"></script>`;
const both = (text, kind = "html") => {
  const added = addLine(text, kind, APP, SITE);
  assert.equal(removeLine(added, APP, SITE), text, "taking it out brings the old file back");
  assert.equal(addLine(added, kind, APP, SITE), "there", "a second time changes nothing");
  return added;
};

test("the line is exactly the one that PixelGuard shows", () => assert.equal(sdkLine(APP, SITE), LINE));

test("the line stands before the end of the head, with the line ends and the indentation of the file", () => {
  assert.equal(both("<html><head><title>A</title></head><body></body></html>"), `<html><head><title>A</title>${LINE}</head><body></body></html>`);
  assert.equal(both("<html>\n  <head>\n    <title>A</title>\n  </head>\n"), `<html>\n  <head>\n    <title>A</title>\n  ${LINE}\n  </head>\n`);
  assert.equal(both("<html>\r\n<head>\r\n</head>\r\n<body>"), `<html>\r\n<head>\r\n${LINE}\r\n</head>\r\n<body>`);
  assert.equal(both("\ufeff<HEAD>\n</HEAD >"), `\ufeff<HEAD>\n${LINE}\n</HEAD >`);
});

test("an end of the head in a comment or a script is not the real one", () => {
  const start = '<head><!-- </head> --><script>document.write("</head>")</script><style>a::after{content:"</head>"}</style>';
  assert.equal(both(`${start}</head>`), `${start}${LINE}</head>`);
  for (const text of ["<body>no head</head>", "<p>a part of a page</p>", "", "<head><!-- never closed </head>", "<head><script>1</head>"]) assert.equal(addLine(text, "html", APP, SITE), "unfit", text);
});

test("the line of another project stays", () => {
  const other = sdkLine(APP, "o".repeat(43));
  assert.equal(both(`<head>${other}</head>`), `<head>${other}${LINE}</head>`);
  assert.equal(removeLine(`<head>${other}</head>`, APP, SITE), "missing");
});

test("a Next.js layout gets the line, with and without a head of its own", () => {
  const without = 'export default function Layout({ children }) {\n  return (\n    <html lang="en">\n      <body>{children}</body>\n    </html>\n  );\n}\n';
  assert.equal(both(without, "next"), without.replace("      <body>", `      <head>${LINE}</head>\n      <body>`));
  const withHead = without.replace("      <body>", "      <head>\n        <link rel=\"icon\" href=\"/icon.svg\" />\n      </head>\n      <body>");
  assert.equal(both(withHead, "next"), withHead.replace("      </head>", `      ${LINE}\n      </head>`));
  const document = "<Html>\n  <Head>\n  </Head>\n  <body />\n</Html>";
  assert.equal(both(document, "next"), `<Html>\n  <Head>\n  ${LINE}\n  </Head>\n  <body />\n</Html>`);
  for (const text of ["export default ({ children }) => children;", "<Html><Head /><body></body></Html>", "<html><body></body></html><html><body></body></html>"]) assert.equal(addLine(text, "next", APP, SITE), "unfit", text);
});

test("which files are pages", () => {
  for (const path of ["index.html", "blog/a/B.HTML", "old.htm", "src/app.html"]) assert.equal(kindOf(path), "html", path);
  for (const path of ["app/layout.tsx", "src/app/layout.jsx", "pages/_document.js", "src/pages/_document.tsx"]) assert.equal(kindOf(path), "next", path);
  for (const path of ["a.php", "html", "app/shop/layout.tsx", "layout.tsx", "app/layout.ts", "index.html.bak"]) assert.equal(kindOf(path), null, path);
  for (const path of ["index.html", "public/index.html", "src/app.html", "Index.HTM", "app/layout.tsx"]) assert.equal(hasHomePage([path]), true, path);
  for (const path of ["about.html", "a/b/index.html", "Downloads/saved-page.html"]) assert.equal(hasHomePage([path]), false, path);
});

test("only a correct address and a correct token are taken", () => {
  for (const [text, origin] of [[APP, APP], [`${APP}/`, APP], ["https://A.example:8443", "https://a.example:8443"], ["http://localhost:3000", "http://localhost:3000"], ["http://127.0.0.1:3000", "http://127.0.0.1:3000"]]) assert.equal(readApp(text), origin);
  for (const text of ["", "pixelguard.example", "http://pixelguard.example", "http://localhost.example", "javascript:alert(1)", "https://user:key@a.example", `${APP}/a`, `${APP}/?a`, `${APP}/#a`, 'https://a.example"><script>']) assert.equal(readApp(text), null, text);
  assert.equal(isSite(SITE), true);
  for (const text of ["", SITE.slice(1), `${SITE}a`, `${SITE.slice(1)}"`, `${SITE}\n`]) assert.equal(isSite(text), false, JSON.stringify(text));
});
