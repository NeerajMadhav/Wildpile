# Wildpile: setup and running guide

How to install, start, configure, share, update and fix Wildpile. For the features and how to play, see [PRODUCT.md](PRODUCT.md).

1. [What you need](#1-what-you-need)
2. [First-time setup](#2-first-time-setup)
3. [Play with friends in the same place](#3-play-with-friends-in-the-same-place)
4. [Play with friends anywhere](#4-play-with-friends-anywhere)
5. [Stop, restart and update](#5-stop-restart-and-update)
6. [Configuration](#6-configuration)
7. [Use your own tunnel or server](#7-use-your-own-tunnel-or-server)
8. [Give the game to someone as a folder](#8-give-the-game-to-someone-as-a-folder)
9. [Saved games and privacy](#9-saved-games-and-privacy)
10. [Fix a problem](#10-fix-a-problem)
11. [Commands for developers](#11-commands-for-developers)

## 1. What you need

**One host** runs the game: a computer, an Android phone, or a free website. Everyone else only needs a browser.

| | Needed | Notes |
|---|---|---|
| Host | Windows, Mac, Linux, or an Android phone with [Termux](#on-an-android-phone-without-a-computer) | Keep it awake and plugged in while you play. No device at all? Use [Render](#a-free-website-no-host-device-needed) |
| Node.js | Version 24 or newer | The Windows launcher offers to install it |
| Internet | Once, for the first setup | After that, only for online play |
| cloudflared | Only for online play | Free, no account. The Windows launcher offers to install it |
| Players' devices | A phone, tablet or computer with a current browser | Nothing to install |

## 2. First-time setup

### Windows

1. Open the project folder.
2. Double-click **`Start Wildpile.cmd`**.
3. If it asks to install Node.js, press **Y**.
4. Wait while it installs and prepares everything. This takes a few minutes, and only happens the first time.
5. When it asks where your friends are, press **1** (here with you) or **2** (anywhere).
6. If Windows Firewall asks about Node.js, allow it on **private networks**. Without this, phones can't connect.

The game opens in your browser. Keep the black window open: closing it stops the game.

### Mac or Linux

1. Install Node.js 24 or newer from https://nodejs.org.
2. Open a terminal in the project folder and check the version:

   ```sh
   node --version
   ```

3. Start the game. The first start also installs and prepares everything:

   ```sh
   npm run play
   ```

### On an Android phone, without a computer

1. Install **Termux** from [F-Droid](https://f-droid.org/en/packages/com.termux/). Its makers advise this version over the one in Google Play.
2. Open Termux, paste this line and press Enter. It installs Node.js and downloads the finished game, which takes a few minutes:

   ```sh
   curl -fsSL https://raw.githubusercontent.com/NeerajMadhav/Wildpile/main/phone.sh | bash
   ```

3. Turn on the phone's hotspot, or connect to the same Wi-Fi as your friends.
4. Type `wildpile` and press Enter. Choose **1** (here with you) or **2** (anywhere).
5. The game opens in your browser. Keep Termux open while you play.

| To | Do this in Termux |
|---|---|
| Play again | Type `wildpile` |
| Stop | Press **Ctrl** on Termux's key row, then **C** |
| Get the newest version | Paste the line from step 2 again. Saved games are kept |

An iPhone can join any game but can't host one, because iPhones don't let apps like this keep running. Use the free website below.

## 3. Play with friends in the same place

This works without internet.

1. Connect the host computer and all phones to the **same Wi-Fi or phone hotspot**.
2. Start the game and choose **1**, or run `npm run play`.
3. On the host, open http://localhost:4321 if it didn't open by itself.
4. Tap **Play**, enter your name, and tap **Open the table**.
5. Friends scan the QR code. On a small screen, tap **Invite friends** to see it.
6. Friends enter a name and tap **Take a seat**.
7. The leader taps **Deal the cards**.

Without a camera, friends can type the address shown under the QR code, tap **Join**, and enter the 4-letter table code.

**Tips**

- If the host is on several networks, pick the right one under **Network your friends are on**.
- **Make a QR code for the Wi-Fi too** creates a code that connects phones to your Wi-Fi. The password stays on your screen and is never sent or saved.
- Phone hotspots only take a few devices. Use a Wi-Fi router for big groups; it doesn't need internet.

## 4. Play with friends anywhere

1. Start the game and choose **2**. On Mac or Linux, install `cloudflared` first, then run:

   ```sh
   npm run play:online
   ```

2. Wait for an address like `https://some-random-words.trycloudflare.com`. It opens by itself.
3. **Everyone uses that address, including the host.** `localhost` can't join in this mode.
4. Open a table and share the link or QR code. Online table codes have 6 characters.

**Good to know**

- The address **changes every time** you start.
- A new address can take a minute to work. If the page doesn't load, wait and refresh.
- Anyone who has the address can open a table, so share it only with friends.
- The game is online only while the host computer is awake and the window is open.

### A free website, no host device needed

Works from any phone, also an iPhone. You set it up once and keep the same address.

1. Open https://render.com/deploy?repo=https://github.com/NeerajMadhav/Wildpile and sign up for the free plan. This needs an account at Render.
2. Confirm, and wait a few minutes until it says the service is live.
3. Open the address it shows. That is your game: share it with friends.

- After 15 minutes without players it falls asleep. The next visit takes about a minute, and unfinished games are gone.
- There is nothing to configure: the game reads its own address from Render.
- To get a newer version, open the service on Render and choose **Manual Deploy**.

## 5. Stop, restart and update

| To | Do this |
|---|---|
| Stop | Close the window, or press `Ctrl+C` in it |
| Start again | Start it the same way as before. It is ready in seconds |
| Continue a saved game | Start again and open the same address. Seats and cards are kept |
| Change the code or get a newer version | Replace the files and start again. The launcher rebuilds only when something changed |
| Set everything up again from zero | Stop the game, delete `node_modules` and `.next-server`, then start again |

After an online restart the address is new, so phones don't recognise their old seat. Open the new address, enter the table code and use the **same name** to ask for your seat back. The leader approves it; if nobody is at the table yet, it can take about a minute.

## 6. Configuration

You don't need to configure anything to play. **Game rules** are changed inside the game: see [PRODUCT.md](PRODUCT.md#6-house-rules).

### Server settings

These are environment variables. There is no settings file, and `.env` files are not used for them.

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `4321` | Port to listen on |
| `WILDPILE_DATA` | `.data` | Folder for saved games |
| `WILDPILE_MAX_ROOMS` | `20`, or `200` online | Most tables at once, from 1 to 5000 |
| `WILDPILE_ONLINE` | off | `1` for internet hosting. Needs `WILDPILE_ORIGIN` |
| `WILDPILE_ORIGIN` | none | The public address, starting with `https://` and without `/` at the end |
| `WILDPILE_TRUST_PROXY` | off | `1` only behind your own proxy or tunnel, to read players' real addresses |
| `WILDPILE_FAST_START` | off | `1` skips the countdown and dealing. Made for tests |

If you used the older names that start with `HOUSEDECK_`, change them to `WILDPILE_`. The old ones no longer work.

### How to set one

This example uses port 5000. The setting lasts until you close the window.

PowerShell:

```powershell
$env:PORT='5000'; npm run play
```

Command Prompt:

```bat
set "PORT=5000" && npm run play
```

Mac or Linux:

```sh
PORT=5000 npm run play
```

### Start options

Add these after `node server.js`:

| Option | What it does |
|---|---|
| `--open` | Opens the game in your browser |
| `--share` | Gets a temporary internet address through Cloudflare |
| `--static` | Uses the plain-file screens from `npm run build:export` |
| `--dev` | Development mode. Can't be combined with `--share` |

`--share` sets `WILDPILE_ONLINE`, `WILDPILE_ORIGIN` and `WILDPILE_TRUST_PROXY` for you.

### Built-in limits

These protect the game and need no setup. Each counts per internet address unless it says otherwise.

| Limit | At home | Online |
|---|---|---|
| Wrong table codes | 200, then 600 a minute | 12, then 12 a minute |
| Joining or reconnecting | 200, then 600 a minute | 60, then 120 a minute |
| New tables | 60, then 60 a minute | 4, then 4 a minute |
| New connections | 1000, then 3000 a minute | 100, then 300 a minute |
| Open connections | 500 | 100 |
| Page requests | No limit | 900, then 1200 a minute |
| Messages from one player | 60, then 600 a minute | The same |
| Reactions from one player | 4, then 30 a minute | The same |

The first number is how many are allowed at once. A message can be up to 16 KB, and the whole server accepts 3,000 connections.

Behind your own proxy or tunnel, set `WILDPILE_TRUST_PROXY=1`. Otherwise all players count as one address.

## 7. Use your own tunnel or server

Skip this if you use option **2** or `npm run play:online`, which do it for you.

### Your own Cloudflare tunnel

In normal mode the game refuses web addresses it doesn't know, so a tunnel needs online mode. Don't share the development server (`npm run dev`).

1. Start the tunnel and leave it open:

   ```sh
   cloudflared tunnel --url http://localhost:4321
   ```

2. In a second window, build the game:

   ```sh
   npm run build
   ```

3. Start it with the address the tunnel printed, without a `/` at the end.

   PowerShell:

   ```powershell
   $env:WILDPILE_ONLINE='1'; $env:WILDPILE_TRUST_PROXY='1'; $env:WILDPILE_ORIGIN='https://your-address.trycloudflare.com'; node server.js
   ```

   Command Prompt:

   ```bat
   set "WILDPILE_ONLINE=1" && set "WILDPILE_TRUST_PROXY=1" && set "WILDPILE_ORIGIN=https://your-address.trycloudflare.com" && node server.js
   ```

   Mac or Linux:

   ```sh
   WILDPILE_ONLINE=1 WILDPILE_TRUST_PROXY=1 WILDPILE_ORIGIN=https://your-address.trycloudflare.com node server.js
   ```

4. Everyone, including the host, opens the tunnel address.

A quick tunnel gets a new address each time, so repeat step 3 with the new one.

### Your own server and domain

This has not been tried on a real server yet. The game needs:

1. Node.js 24 or newer, then `npm ci` and `npm run build`.
2. The same three settings as above, with your own address as `WILDPILE_ORIGIN`.
3. A proxy in front that provides HTTPS, passes WebSocket connections on `/ws`, and adds the visitor's address to `X-Forwarded-For`.
4. A `WILDPILE_DATA` folder that survives restarts.
5. Only **one** running copy, because tables live in that program's memory.

`/healthz` answers `{"ok":true,"app":"wildpile"}` while the server runs, for uptime checks.

## 8. Give the game to someone as a folder

This makes a folder that runs on another Windows PC without installing Node.js.

1. On Windows, run:

   ```powershell
   npm run build:windows
   ```

2. Copy the whole `dist/Wildpile` folder, for example with a USB stick.
3. On the other PC, double-click **`Start Wildpile.cmd`** inside it.

Online play on that PC still needs `cloudflared`; the launcher offers to install it. Run step 1 again after every change to the game.

## 9. Saved games and privacy

- Running games are saved on the host in `.data/rooms`, one file per table, after every move.
- An empty table is deleted after **24 hours**, or **2 hours** online.
- These files contain everyone's cards and seat keys. **Never share or publish `.data`.**
- To delete all saved games, stop the game and delete the `.data` folder.
- Names, characters, looks and saved rule sets stay in each player's own browser. **Clear Wildpile data** under **Settings** on the first screen removes them.
- There are no accounts, ads or tracking.

## 10. Fix a problem

| Problem | What to do |
|---|---|
| Termux says "Process completed (signal 9)" | Android closed it to save memory. Close other apps, set Termux's battery use to unrestricted, and type `wildpile` again |
| Termux says "error: 404" | A new version was being put online. Wait five minutes and paste the line again |
| The line for Termux shows an error | Check the internet and paste it again. Use Termux from F-Droid, not Google Play |
| Friends open `localhost` and nothing happens | `localhost` only works on the host. Friends use the QR code, or the address under **Friends** in the host's window |
| The host phone finds no network, but its hotspot is on | On a friend's phone, open the details of that Wi-Fi. Add `:4321` to the address called **Gateway** or **Router** and open it, such as `192.168.43.1:4321` |
| Phones can't open the page | Use the same Wi-Fi as the host. Allow Node.js on **private networks** in Windows Firewall |
| It still doesn't load on a phone | Turn mobile data off. If the phone says the Wi-Fi has no internet, choose to stay connected |
| It fails on guest, school or office Wi-Fi | These often keep devices apart. Use a phone hotspot |
| The QR code leads nowhere | Choose another entry under **Network your friends are on** |
| "Port 4321 is already in use" | Close the other window, or set another `PORT` |
| "Wildpile is already running in another window" | Close that window before starting online play |
| "Online play needs the free cloudflared program" | Windows: `winget install --id Cloudflare.cloudflared`. Then start again |
| "Cloudflare did not answer" | Check the internet connection and try again in a minute |
| The online page doesn't load at first | Wait a minute and refresh. New addresses need a moment |
| "The internet link closed" | Close the window and start again. You get a new address |
| Players can't join through a tunnel, or see a CORS or origin error | `WILDPILE_ORIGIN` must match the address exactly. See [section 7](#7-use-your-own-tunnel-or-server) |
| "Wildpile has not been built yet" | Run `npm run build` |
| "The exported screens are missing" | Run `npm run build:export` |
| The first setup fails | It needs the internet. Check the connection and start again |
| "Too many tries. Wait a minute." | Someone on your internet connection entered many wrong codes. Wait a minute and try again |
| "Too many requests" or error 429 | The page was loaded very often from one address. Wait a moment and reload |
| "Something went wrong on the host" | Try again or reload. The details are in the host's window |
| "This game can't be saved right now" | Check free disk space, and that the `.data` folder can be written to |
| "This browser is too old" | Update the browser or use another one |
| No sound | Tap the screen once, and check **Settings** and the phone's silent switch |
| No vibration on iPhone | iPhones don't let websites vibrate |
| The phone gets warm or the game stutters | Turn on **Lighter mode** in **Settings** |

## 11. Commands for developers

First time: `npm install`, and `npx playwright install` for the browser tests.

| Command | What it does |
|---|---|
| `npm run dev` | Development mode, which updates as you edit |
| `npm run build` | Builds the full version |
| `npm start` | Starts the full version |
| `npm run build:export` | Builds the plain-file version |
| `npm run start:export` | Starts the plain-file version |
| `npm run play` | Installs and builds what is missing, starts, and opens the browser |
| `npm run play:online` | The same, with an internet address |
| `npm run build:windows` | Makes the folder from [section 8](#8-give-the-game-to-someone-as-a-folder) |
| `npm run build:phone` | Makes `dist/wildpile-phone.tgz`, the download for Android phones. GitHub does this after every push |
| `npm test` | Game, server and screen-logic tests, in seconds. One test is skipped until you have run `npm run build` |
| `npm run test:sim` | Plays about 17,000 complete random games. Set `SIM_GAMES` to change how many |
| `npm run test:e2e` | Browser tests. Needs `npm run build` and `npm run build:export` first |
| `npm run test:all` | All tests, one after another |
| `node scripts/measure-download.js` | Shows how much a phone downloads |

Don't run a build while people are playing: it replaces files the running game uses.

The code's structure, and how to add a rule or card, are in [README.md](README.md#develop).
