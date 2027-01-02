<img src="docs/icon.png" width="96" alt="Nerdium's icon: a blue element tile that says Nr, number 119">

# Nerdium

**A web browser, in its element.** Tabs that stay in groups, a box that does your sums, encrypted passwords, and Nert, a small bird in glasses who
helps with the rest. For Windows, and for Linux if you don't mind being the first to try it. It used to be called Wren.

![The start page: a clock, one box to type in, and eight sites as element tiles, over green pixel hills. Nert sits on the box.](docs/home.png)

## Get it

**Windows 10 or 11:** [download nerdium-setup.exe](https://nerdium-browser.netlify.app/download/nerdium-setup.exe) and open it. No administrator password. It
isn't signed by a company, so Windows will warn you: **More info**, then **Run anyway**. Smart App Control (on some newer PCs) may refuse it. After that it
keeps itself up to date.

**Linux**, the bare-bones one, from a terminal:

```
curl -fsSL https://raw.githubusercontent.com/dpatel7-dev/nerdium/main/docs/get.sh | sh
```

`nerdium --update` gets the newest, `nerdium --full` opens it with everything, and `nerdium --remove` takes it off.

> **Untested on a real Linux computer.** Its own tests pass on Ubuntu 24.04 on a machine without a screen. Nobody has sat down and used it.

**Nerdium Lite** is the same browser on the engine Windows already has (WebView2). It's half a megabyte, and has no authenticator or cloud. In Terminal:

```
powershell -c "curl.exe -fsSL https://raw.githubusercontent.com/dpatel7-dev/nerdium/main/docs/get.ps1 | Out-String | iex"
```

The two sit side by side. The big one brings Lite's settings along, and offers to bring its passwords. Lines like these run whatever they fetch, so read them
first if you like: [get.sh](docs/get.sh), [get.ps1](docs/get.ps1).

## Tabs

Pages you open from one another stay together as a **group**, with a name and a colour. Fold a group up, drag tabs in and out, or put the whole lot
away for another day. Tabs go along the top, or down the side.

**The Table** (Ctrl + Shift + A) shows every open tab as an element. Groups are columns, as they are on the real one.

![The Table: two groups of tabs as columns of element tiles, and the rest underneath](docs/table.png)

## The box

One box for addresses, searches, open tabs, saved pages and history. It also works out sums (`2^10 * 3`), units (`72 f to c`), number bases
(`255 in hex`), colours (`#234f8f`) and elements (`iron`), all on your computer. It searches with Google unless you pick another. **Ask AI** opens
Google AI Mode, Perplexity, ChatGPT, Claude or Duck.ai with your question filled in. Those are other companies' websites; there's no AI inside
Nerdium. When Google stops to check you're a person, Nert offers to ask DuckDuckGo instead.

## Nert

Click him, or press Alt + N:

| | |
| --- | --- |
| **The gist** | The sentences that matter, in the page's own words, and a box to look for the rest. |
| **Plain view** | Just the words and pictures. |
| **Read it to me** | Out loud, with your computer's own voice. |
| **Darken this site** | Turns a bright page dark, and remembers. |
| **Remove something** | Click anything on the page, and it stays gone. |
| **Pop the video out** | In a little window that stays on top. |
| **Translate it** | Opens the page in Google Translate, which tells Google its address. |
| **Copy a clean link** | Without the bits that follow you around. |
| **Bring it back later** | Closes the page now, and opens it in an hour, this evening, tomorrow, or on Monday. |
| **Start a timer** | For getting on with something. |
| **Sort my tabs** | Closes doubles, and groups each site's. There's an Undo. |
| **Put other tabs to sleep** | Gives back the memory they were using. |
| **Find something I read** | By any words that were on it. (Off until you say yes.) |

## The start page

Press **Customise**. Move anything, take it off, or add widgets: a calendar, a timer, a calculator, 2FA codes, world clocks, memory, recent pages, a note. Saved
pages can be elements, icons or a list; right-click one to rename it, recolour it or remove it. There are twelve moving backgrounds, six logos (the number on
them is the version you have), and a pixel style with chunky corners and letters.

![A start page with codes, a calendar and a calculator beside the search box](docs/widgets.png)

## The authenticator

The six-digit codes sites ask for, behind the keyhole at the top right (Alt + K). Open the page with the square code and press **Scan**, and it reads it off the
page. When a site asks for a code, Nert offers to fill it in. The secrets are encrypted with your passwords, and the page that shows the digits never sees them.

Keep each site's backup codes somewhere else, like on paper. A code on the same computer as the password is handy, and safer than no code at all, but for your most
important account a phone is safer still.

## Nerdium Cloud

Your settings, saved pages and groups on every computer. They're encrypted on yours first (AES-256-GCM, with a key from your sync password by PBKDF2, 600,000
rounds), so the server keeps a box it can't open. Passwords and codes don't go at all. It needs a server of its own: see [cloud/](cloud/README.md).

## Passwords and accounts

Nerdium offers to remember passwords, fills them in when you say so, makes up strong ones, brings yours over from Chrome or Edge, and can
check them against known leaks without sending them anywhere. They're kept in one encrypted file (AES-256-GCM). Your computer's keychain
holds the key for your account, or you can set a main password (scrypt). Programs you run yourself could get past the first of those, but not the second while
it's locked. Lite does the same with AES-256 and HMAC, on Windows only.

Sign in to **Google and GitHub** once, on their own pages. When another site has a button for them, Nert offers to press it. Nerdium only knows
whether you're signed in: it never sees that password, and isn't given a key to your account.

## Is it safe?

- **Private connections first.** If a site hasn't got one, Nerdium asks before opening it.
- **Look-alike addresses.** It warns you when an address is dressed up as one you know.
- **Ads and trackers are kept out.** If that breaks a site, click its padlock and let that one through.
- **Pages can't talk to Nerdium.** When it needs to read one, it looks from a world of its own that the page can't see.
- **The engine is Nerdium's to keep up to date**, so take updates when it offers them: old Chromiums have known holes. It has no list of dangerous sites to check, as Chrome
  has. Lite does, because its engine is Microsoft's.
- **Nothing about you is sent anywhere** by Nerdium. No accounts, no counting. What you type goes to the search engine you chose, once you press Enter.
- **What it keeps is on your computer**: `%LOCALAPPDATA%\nerdium-chromium\data`, or `~/.local/share/nerdium-chromium/data`. Except for the passwords, they're plain files.

It has not been looked over by a security professional. **It's not a VPN**: sites still see your internet address. There are no extensions, and
there's one window.

## Light on memory

A tab you haven't looked at for a minute is paused. After 15 (you choose), it's let go of completely, and wakes where you left it. Measured with
version 0.1 on Windows 11, everything included:

| | |
| --- | --- |
| The start page | about 120 MB |
| One simple page | 157 MB |
| Eight pages awake (Wikipedia, GitHub, The Verge, BBC, NASA and others) | 969 MB |
| The same eight, seven of them roosting | 349 MB |
| Doing nothing | under 1% of one processor core |

![Dark mode, with the city behind the start page](docs/night.png)

The countries behind the start page are from [DiceBoot](https://github.com/dpatel7-dev/DiceBoot). There are twelve, and you get a different one each day.

## For people who like code

```
cd chromium && npm install && npm start                      run it from here
npm run exe                                                  make nerdium-setup.exe (on Windows)
sh tests/chromium.sh        tests\chromium.ps1               the tests: they drive the real thing
python3 tests/cloud.py                                       the cloud's tests
build.ps1, tests\run.ps1    linux/nerdium, tests/run.sh      the same for Lite
```

| | |
| --- | --- |
| `ui/` | the browser: everything you see, and everything Nerdium knows. The same in every edition, no framework, nothing to build |
| `chromium/` | the program around it, on Electron. `vault.js` is the passwords and codes |
| `windows/`, `linux/` | the same program for Lite, on WebView2 and WebKitGTK |
| `cloud/`, `docs/` | the server and its dashboard, and the website |
| `tests/` | one set of tests for every edition |

To publish a version: change `VERSION`, then make a release on GitHub with a tag like `v4.0.0`. GitHub builds the .exe and adds it.

MIT licence. On Windows it comes with Microsoft's [WebView2](https://developer.microsoft.com/microsoft-edge/webview2/) library (its licence is in `windows/lib`). The lettering is Hanken Grotesk and Pixelify Sans, and the square codes are read by jsQR; their licences are beside them.
