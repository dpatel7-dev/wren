<img src="docs/icon.png" width="96" alt="wren's icon: Miles, a white pixel swallow, on his wire">

# wren

**A small web browser with its tabs on a wire.** Pages you open from each other hang together as a trip, and Miles the swallow does odd
jobs. For Windows, and for Linux if you don't mind being the first to try it.

wren has no web engine of its own to carry around. It uses the one your computer already has: Microsoft WebView2 on Windows, WebKitGTK
on Linux.

![The start page: a big clock and one box to type in, over green pixel hills with sheep and a windmill. Miles, a blue swallow, sits on a telephone wire.](docs/home.png)

## Get it

**Windows 10 or 11.** Right-click Start, choose **Terminal** (or **Windows PowerShell**), paste this and press Enter:

```
powershell -c "curl.exe -fsSL https://raw.githubusercontent.com/dpatel7-dev/wren/main/docs/get.ps1 | Out-String | iex"
```

It builds wren on your PC with the compiler that's already in Windows, and puts it in Start and on your desktop. No administrator
password. Windows doesn't let any program pin itself to the taskbar, so Miles shows you the two clicks. wren isn't signed by a company, so
Windows will warn you about the installer, and Smart App Control (on some newer PCs) may refuse to run it.

**Linux**, with GTK 3 and WebKitGTK 4.1 (it tells you the line to type if they're missing):

```
curl -fsSL https://raw.githubusercontent.com/dpatel7-dev/wren/main/docs/get.sh | sh
```

Lines like these run whatever they fetch, so read them first if you like: [get.ps1](docs/get.ps1), [get.sh](docs/get.sh). If you have the code already,
run `install.ps1` or `install.sh` from its folder instead.

> **Untested on a real Linux computer.** Its own tests pass on Ubuntu 24.04 on a machine without a screen. Nobody has sat down and used it.

The install page, with pictures and every step, is at [get-wren-browser.netlify.app](https://get-wren-browser.netlify.app/).

## The country

Behind the start page is a small moving country, painted in big pixels: windy hills, a city, the sea floor, nine more. It's a different one each
day unless you pick your own, and it goes dark when it does where you are. The paintings are from
[DiceBoot](https://github.com/dpatel7-dev/DiceBoot).

## Trips

Open a link from a page, and the two hang side by side as a trip, with one sign and one name. Fold a trip up when it's in the way. Set it down
when you're done for the day, and it waits on your start page until you pick it up again.

![Two trips hanging from the wire above a page, each behind a small blue sign with its name. Miles sits over the tab that's open.](docs/trips.png)

## Miles

He flies along the wire while a page loads, and it lights up behind him. Click him (or press Alt + M) and he works:

| | |
| --- | --- |
| **Bird's-eye view** | The sentences that matter, and a box to look for the rest. Click one to see it on the page. |
| **Clear skies** | Just the words and pictures, none of the clutter. |
| **Sing it to me** | Reads the page out loud, with your computer's own voice. |
| **Peck something off** | Click anything on the page, and it stays gone. |
| **Pop the video out** | Puts a video in a little window that stays on top. |
| **Copy a clean link** | The address, without the bits that follow you around. Ctrl + Shift + C does it too. |
| **Send it off, back later** | Closes the page now, and opens it in an hour, this evening, tomorrow, or on Monday. |
| **Line up the tabs** | Closes double and empty tabs, and puts each site's together. There's an Undo. |
| **Settle the others** | Puts your other tabs to sleep, and gives back the memory they were using. |
| **Retrace my steps** | Finds something you read by any words that were on it. (Off until you say yes.) |

None of this uses an AI or a server. Bird's-eye view is the page's own sentences, picked by counting, so he can't make anything up.

## Looking things up

One box for addresses, searches, open tabs, saved pages and history. It searches with Google unless you pick another. **Ask an AI** beside it
opens Google AI Mode, Perplexity, ChatGPT, Claude or Duck.ai with your question filled in. Those are other companies' websites; there's no AI
inside wren.

Google sometimes stops to check you're a person. wren can't answer that for you, but Miles offers to ask DuckDuckGo instead.

## Google and GitHub

Sign in to them once, on their own pages, under **Accounts**. When another site has a "Sign in with Google" or "with GitHub" button, Miles
offers to press it. wren only knows whether you're signed in: it never sees that password, and isn't given a key to your account.

## Passwords (Windows)

wren offers to remember them, fills them in when you say so, makes up strong ones, brings yours over from Chrome or Edge, and can check
them against known leaks without sending them anywhere.

They're kept in one file, sealed with AES-256 and signed with HMAC-SHA256. Windows holds the key for your account, or you can set a main
password (PBKDF2, 600,000 rounds). Programs you run yourself could get past the first of those, but not the second while it's locked. If your
PC has Windows Hello, it asks for you before showing or copying one.

![The passwords page: a list of sites and names, each password shown as dots.](docs/passwords.png)

On Linux wren doesn't keep passwords yet.

## Is it safe?

- **Private connections first.** If a site hasn't got one, wren asks before opening it.
- **Look-alike addresses.** It warns you when an address is dressed up as one you know.
- **Ads and trackers are kept out.** If that breaks a site, click its padlock and let that one through.
- **Pages can't talk to wren.** When wren needs to read one, it looks from a world of its own that the page can't see.
- **The engine is kept up to date by your system.** On Windows, Microsoft's checks for dangerous sites and downloads are on. WebKitGTK has no
  such check.
- **Nothing about you is sent anywhere** by wren. No accounts, no counting. What you type goes to the search engine you chose, once you press Enter.
- **What it keeps is on your computer**: `%LOCALAPPDATA%\wren\data`, or `~/.local/share/wren/data`. Except for the passwords, they're
  plain files.

It has not been looked over by a security professional.

## What it isn't

- **It's not a VPN.** Sites still see your internet address.
- There are no extensions, there's one window, and nothing syncs between computers.

## Light on memory

A tab you haven't looked at for a minute is paused. After 15 (you choose), it's let go of completely, and wakes where you left it. Measured
with version 0.1 on Windows 11, everything included:

| | |
| --- | --- |
| The start page | about 120 MB |
| One simple page | 157 MB |
| Eight pages awake (Wikipedia, GitHub, The Verge, BBC, NASA and others) | 969 MB |
| The same eight, seven of them roosting | 349 MB |
| Doing nothing | under 1% of one processor core |

![Dark mode](docs/night.png)

## For people who like code

```
powershell -ExecutionPolicy Bypass -File build.ps1 -Run      build it and open it (Windows)
powershell -ExecutionPolicy Bypass -File tests\run.ps1       the tests: they drive the real thing, off the screen
powershell -ExecutionPolicy Bypass -File setup\build.ps1     make wren-setup.exe
python3 linux/wren                                         run it from here (Linux)
sh tests/run.sh                                              the same tests (Linux)
```

| | |
| --- | --- |
| `ui/` | the browser: everything you see, and everything wren knows. The same on both systems, no framework, nothing to build |
| `ui/brain.js` | the thinking. `ui/jobs.js` is what Miles can do, `ui/bird.js` is him |
| `windows/`, `linux/` | the thin program around it: a window, the pages, and a few files. `windows/Vault.cs` is the passwords |
| `setup/` | the Windows installer |
| `tests/` | `brain.js` for the thinking, `live.js` for the real thing, `safe.js` for passwords and safety |
| `docs/` | the install page |

MIT licence. On Windows it comes with Microsoft's [WebView2](https://developer.microsoft.com/microsoft-edge/webview2/) library (its licence is in `windows/lib`).
