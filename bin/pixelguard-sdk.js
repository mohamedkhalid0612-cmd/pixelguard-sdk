#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { relative, resolve, isAbsolute } from "node:path";
import { parseArgs } from "node:util";
import { changePages, findPages } from "../lib/install.js";
import { hasHomePage, isSite, readApp, sdkLine } from "../lib/pages.js";

const HELP = `Connects your website to PixelGuard by adding one line to its pages.

Run it in the folder of your website. Copy the complete command from PixelGuard, it holds these two values:

  --app=https://your-pixelguard-address --site=YOUR_TOKEN

  --app       The address of PixelGuard
  --site      The token of your website, from PixelGuard
  --dry-run   Shows what would change, and changes nothing
  --remove    Takes the line out of your pages again
  --version   Shows the version
  --help      Shows this text`;

const say = (text = "") => process.stdout.write(`${text}\n`);
function stop(text) {
  process.stderr.write(`${text}\n`);
  process.exitCode = 1;
}
/** A file name is data. It must not be able to steer the terminal. */
const clean = (path) => path.replace(/[\u0000-\u001f\u007f-\u009f]/g, "?");
const count = (number) => (number === 1 ? "1 page" : `${number} pages`);
function list(paths) {
  for (const path of paths.slice(0, 20)) say(`  ${clean(path)}`);
  if (paths.length > 20) say(`  and ${paths.length - 20} more`);
}
const byHand = (app, site) => `Add this line by hand, just before </head>, on the home page too:\n\n  ${sdkLine(app, site)}\n\nWordPress, Shopify, Wix and similar: in the settings of your website, look for the field for code in the head.`;

/** The folder of the user, or one above it. Nobody keeps a website there, but a terminal often opens there. */
function isTooHigh(folder) {
  const way = relative(folder, homedir());
  return !way.startsWith("..") && !isAbsolute(way);
}

async function main() {
  let options;
  try {
    options = parseArgs({
      options: { app: { type: "string" }, site: { type: "string" }, "dry-run": { type: "boolean" }, remove: { type: "boolean" }, version: { type: "boolean" }, help: { type: "boolean", short: "h" } },
    }).values;
  } catch (error) {
    return stop(`${error.message.split("\n")[0]}\n\n${HELP}`);
  }
  if (options.help) return say(HELP);
  if (options.version) return say(JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version);
  const { site = "", remove = false, "dry-run": dryRun = false } = options;
  if (!options.app || !site) return stop(`The address or the token is missing. Copy the complete command from PixelGuard.\n\n${HELP}`);
  const app = readApp(options.app);
  if (!app) return stop("The address must look like https://your-pixelguard-address, without a path. Copy the complete command from PixelGuard.");
  if (!isSite(site)) return stop("The token is not complete. Copy the complete command from PixelGuard.");

  const root = resolve(".");
  if (isTooHigh(root)) return stop(`This is not the folder of a website: ${clean(root)}\nOpen the folder that holds your home page, for example with "cd my-website", and run the command there. Nothing was changed.`);
  const { pages } = await findPages(root);
  if (!remove && !hasHomePage(pages)) return stop(`No home page was found in ${clean(root)}, so nothing was changed.\nIf this is the wrong folder, open the one with your website and run the command there.\n\nIf your website has no HTML files: ${byHand(app, site)}`);

  const { changed, there, unfit, failed, more } = await changePages(root, { app, site, remove, dryRun });
  if (dryRun) say("Only a look. Nothing was changed.\n");
  if (changed.length > 0) {
    say(`${dryRun ? "The line would be" : "The line was"} ${remove ? "taken out of" : "added to"} ${count(changed.length)}:`);
    list(changed);
  }
  if (there.length > 0) say(remove ? `${count(there.length)} did not have the line.` : `${count(there.length)} had the line already.`);
  if (unfit.length > 0) {
    say(`\n${count(unfit.length)} left as before, because there is no </head> or the file is too large or not UTF-8:`);
    list(unfit);
  }
  if (more) say("\nThere are more pages than this command changes at once. Add the line to the others by hand.");
  if (failed.length > 0) stop(`\n${count(failed.length)} could not be changed:\n${failed.slice(0, 20).map((path) => `  ${clean(path)}`).join("\n")}`);
  if (remove || dryRun) return;
  if (changed.length + there.length === 0) return stop(`\n${byHand(app, site)}`);
  say(`\nNext: put the new version of your website online, then press "Verify website" in PixelGuard.\nTo take the line out again, run the same command with --remove.`);
}

main().catch((error) => stop(`Something went wrong: ${clean(String(error?.message ?? error))}`));
