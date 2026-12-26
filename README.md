# Wildpile

*Your friends, your rules, one wild pile.* A card game for 2 to 15 friends where the group decides the rules. One computer or Android phone hosts, and everyone else joins from any browser. It works without internet, or online.

![How Wildpile works: 1. one laptop or Android phone opens a table, 2. friends scan the QR code and pick a name and a character, 3. everyone plays by matching the colour or the number](docs/images/how-it-works.png)

| Read | For |
|---|---|
| [GUIDE.md](GUIDE.md) | First-time setup, running, configuration, online play, and fixing problems |
| [PRODUCT.md](PRODUCT.md) | Every feature, card, style and house rule, and how to use them |

## Play

One device hosts the game. Everyone else just opens a link or scans a QR code: nothing to install.

### You have a laptop

1. Download this project: green **Code** button, **Download ZIP**, then unpack it.
2. **Windows:** double-click `Start Wildpile.cmd`. **Mac or Linux:** install [Node.js](https://nodejs.org) 24 or newer, then run `npm run play` in the folder.
3. Choose **1** if your friends are with you, or **2** if they are somewhere else. On Mac or Linux, use `npm run play:online` for friends somewhere else.
4. Tap **Play**, then **Invite friends**. They scan the QR code.

The first start needs the internet and takes a few minutes. After that, playing together in one place works without it.

### You only have an Android phone

1. Install **Termux**, a free app, from [F-Droid](https://f-droid.org/en/packages/com.termux/).
2. Open it, paste this line and press Enter. It takes a few minutes, only once:

   ```sh
   curl -fsSL https://raw.githubusercontent.com/NeerajMadhav/Wildpile/main/phone.sh | bash
   ```

3. Turn on your hotspot and let your friends connect to it.
4. Type `wildpile`, press Enter, and choose **1**. The game opens in your browser at `localhost`, which only works on your phone.
5. Tap **Play**, then **Invite friends**. They scan the QR code, or type the friends' address shown in Termux.

Next time, start at step 3. No internet is needed then.

### You only have an iPhone, or want a link that always works

An iPhone can't host the game itself, so let a free website host it. You do this once:

1. Tap the button and sign up for Render's free plan.
2. Tap **Apply** or **Deploy**, and wait a few minutes.
3. Open the address it gives you, such as `https://wildpile-abcd.onrender.com`. That is your game. Share it with friends.

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/NeerajMadhav/Wildpile)

After 15 quiet minutes the website falls asleep. The first visit then takes about a minute, and unfinished games are gone.

**Phones can't connect?** On Windows, allow Node.js on **private networks** in the firewall, and avoid guest Wi-Fi. More fixes are in [GUIDE.md](GUIDE.md#10-fix-a-problem).

## Highlights

![Four of the game styles on a phone: Truth or Dare, Bluff, Team Up and Power Up](docs/images/game-styles.png)

- Seven styles: Classic, Two-Sided, Brutal, **Team Up**, **Truth or Dare**, **Bluff** and **Power Up**. Plus **Just Cards** for your own rules.
- 75 truths and 75 dares with an Indian touch, and everyone can add up to three of each.
- More than 30 house rules, surprise rules, and rule sets you can save.
- Cards are dealt one by one, and they lift, pause and land like real ones.
- Press and hold any card to learn what it does.
- A lost connection keeps your seat. Five missed turns in a row and the others finish the round without you.
- Friends can join mid-game; the table votes on how.
- Truly random cards, and rounds that end in a sensible time.

## Develop

All commands are in [GUIDE.md](GUIDE.md#11-commands-for-developers). The main ones:

| Command | What it does |
|---|---|
| `npm run dev` | Development mode |
| `npm run build` / `npm start` | Full Next.js server |
| `npm run build:export` / `npm run start:export` | Plain-file screens with the same game server |
| `npm run build:phone` | The download that `phone.sh` puts on an Android phone |
| `npm test` | Engine, server and screen-logic tests |
| `npm run test:sim` | Thousands of complete random games |
| `npm run test:e2e` | Browser tests. Needs both builds, and `npx playwright install` once |

| Folder | Holds |
|---|---|
| `src/engine/` | Cards, turns, rules, scoring. Pure functions: no network, no screens |
| `src/server/` | Rooms, live connections, saving, security checks |
| `src/app/`, `src/components/` | Next.js pages and screens |
| `src/client/` | The phone's connection, sound, movement and saved choices |
| `src/styles/` | Colours and layout |
| `scripts/` | Setup, builds and the game simulation |
| `phone.sh`, `render.yaml`, `.github/` | Hosting on an Android phone or on Render, and the automatic phone download |
| `test/` | Engine, server, screen-logic, simulation and browser tests |

**To add a rule:** add one entry in `src/engine/rules.js`, use it in `src/engine/game.js`, and add a test. The rule picker, checks and summary pick it up from that entry.

**To add a card:** add it to a deck in `src/engine/cards.js`, its effect in `src/engine/game.js`, its name and hint in `src/client/words.js`, and its explanation in `src/client/guide.js`.

**To add a truth or dare:** add a line to `src/engine/prompts.js`.

**Rules to keep:** the server decides every move; `src/server/views.js` is the only place that builds what a phone may see; real games always use `secureRng`.

## More

- Server settings such as the port: [GUIDE.md](GUIDE.md#6-configuration)
- Your own tunnel or server: [GUIDE.md](GUIDE.md#7-use-your-own-tunnel-or-server)
- Saved games contain hands and seat keys. Keep `.data` private.
- Background: [plan](docs/plans/2026-12-25-wildpile-plan.md) and [scenarios](docs/plans/2026-12-25-wildpile-scenarios.md)
