# PixelGuard one-click SDK

Connects your website to PixelGuard with one command. PixelGuard takes pictures of your pages, compares them after every update, and shows you what changed.

## Install

1. In PixelGuard, open **Website** in your project and copy the **install command**. It already holds your address and your token.
2. Open a terminal in the folder of your website, the one with your home page.
3. Paste the command and press Enter.

4. Put the new version of your website online, then press **Verify website** in PixelGuard.

The command on Windows:

```
npx.cmd --yes https://github.com/mohamedkhalid0612-cmd/pixelguard-sdk/releases/download/v1.0.0/pixelguard-sdk-1.0.0.tgz --app=https://your-pixelguard-address --site=YOUR_TOKEN
```

On macOS and Linux it begins with `npx` instead of `npx.cmd`. Windows PowerShell often refuses `npx`, because that is a script file. `npx.cmd` is the same program and works everywhere on Windows.

You need [Node.js](https://nodejs.org) 18.3 or newer.

## What it does

It adds one line to your pages, just before `</head>`:

```html
<script async src="https://your-pixelguard-address/sdk/v1.js" data-site="YOUR_TOKEN"></script>
```

| Your website | What changes |
|---|---|
| HTML files | Every page with a `</head>`, up to 500 |
| React, Vue, Angular, Svelte | The one HTML file of the project |
| Next.js | `app/layout` or `pages/_document` |
| WordPress, Shopify, Wix and similar | Nothing. The command shows the line, and you paste it into the field for code in the head |

Folders such as `node_modules`, `dist`, `build` and `test` are left out. If your website is built by a tool, build it again after the command.

## Options

| Option | Meaning |
|---|---|
| `--dry-run` | Shows what would change, and changes nothing |
| `--remove` | Takes the line out of your pages again |
| `--help`, `--version` | Shows the help or the version |

You can run the command again at any time. A page that has the line stays as it is.

## Safety and privacy

- The command changes files only in the folder where you run it. It follows no links to other folders.
- It uses no network and has no dependencies. `npx` itself downloads this package.
- The token is not a secret. It says which website this is, and it gives nobody access to your PixelGuard account.
- The line sends PixelGuard the token and the path of the page, for example `/menu`. It sets no cookies and does not read what visitors type.
- PixelGuard never trusts this message. It only makes PixelGuard look at your verified website sooner.
- If your website has a Content-Security-Policy, allow the address of PixelGuard in `script-src` and `connect-src`.

## For developers

```
npm test
```

`lib/pages.js` decides which files are pages and where the line goes. `lib/install.js` reads and writes the files. `bin/pixelguard-sdk.js` is the command.

Published releases are immutable: nobody can change the files of a version afterwards. Every fix is a new version.

## Licence

[MIT](LICENSE)
