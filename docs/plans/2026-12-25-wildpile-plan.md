---
title: Wildpile, end-to-end implementation plan
status: in-progress
created: 2026-12-25
source: Chat requirements (no separate spec; requirements and acceptance criteria are included below)
---

# Wildpile: end-to-end implementation plan

## Summary

Wildpile is a shedding-style card game for 2–15 friends where the group decides the rules. It is one Next.js app for both screens and server, and players join from any browser. The same game can run on a laptop, on the internet, or inside a phone app.

**Companion document:** [Situations and edge cases](2026-12-25-wildpile-scenarios.md) lists what must happen in each situation and which unit handles it. It is part of this plan.

**How to read this plan:** Part → Unit (U1, U2…) → numbered step → lettered sub-step. Each unit ends with a **Verify** line and is not done until that proof passes.

## Progress

**Part A: Foundations**
- [x] U1: Project setup
- [ ] U2: Real-phone connection test

**Part B: Game engine**
- [x] U3: Cards, decks and dealing
- [x] U4: Turns, basic play and round end
- [x] U5: House Rules
- [x] U6: Just Cards mode
- [x] U7: Presets and Two-Sided play

**Part C: Rooms and connections**
- [x] U8: Rooms, seats and message contract
- [x] U9: Private hands and rejoining
- [x] U10: Timers, leader handover and recovery
- [ ] U11: Nearby hosting and QR joining (built and tested on this computer; still needs: phone test with internet off)

**Part D: Screens**
- [ ] U12: Visual identity and card art (built and tested on this computer; still needs: your approval of the card style)
- [ ] U13: Home, join and lobby (built and tested on this computer; still needs: a first-time tester)
- [x] U14: Rule picker
- [x] U15: Game table and hand
- [ ] U16: Just Cards controls (built and tested on this computer; still needs: a group round)
- [ ] U17: Animation, sound and accessibility (built and tested on this computer; still needs: check on a mid-range phone)
- [ ] U17A: Fun and friendly moments (built and tested on this computer; still needs: three rounds with friends)
- [ ] U17B: Light, cool and fast (built and tested on this computer; still needs: 30-minute battery and heat test on a phone)

**Part E: Prove version 1**
- [x] U18: Automated full games
- [ ] U19: Real game night

**Part F: Online**
- [ ] U20: Online safety
- [ ] U21: Online launch

**Part G: Phone apps**
- [ ] U22: Android hosting trial
- [ ] U23: Android app
- [ ] U24: iPhone app

**Part H: Release and growth**
- [ ] U25: Legal and public release
- [ ] U26: Later features

**Resume:** version 1 is built. Next is U2 and U19 with real phones and friends, then the units marked "still needs". Nothing is committed yet.

---

## 1. What we are building

### 1.1 Requirements

| ID | Requirement | Done when |
|---|---|---|
| F-1 | Friends join quickly | AC-1: with the network connected, a friend goes from room QR to a seat by entering only a name |
| F-2 | Works offline | AC-2: a full game finishes on a local network with no internet |
| F-3 | Works online | AC-3: players on different networks finish a game together |
| F-4 | Works on phone and web | AC-4: current Android Chrome, iPhone Safari and desktop browsers can all play |
| F-5 | 2–15 players | AC-5: a 15-player game finishes with no lost or duplicated cards |
| F-6 | Any workable hand size | AC-6: starting cards can be set from 1 to 25, and enough decks are added automatically |
| F-7 | House Rules | AC-7: every rule can be changed separately, and the server enforces it |
| F-8 | Just Cards | AC-8: any card can be played on any other card, and the group decides what is legal |
| F-9 | Presets | AC-9: Classic, Two-Sided and Brutal work, and custom presets can be saved |
| F-10 | Simple and smooth | AC-10: Home has two main choices, and advanced rules stay hidden until requested |
| F-11 | Players can drop and return | AC-11: a returning player gets the same seat and hand |
| F-12 | Fair play | AC-12: a player's browser never receives another player's hidden cards |
| F-13 | Original identity | AC-13: no third-party game name, logo, art, card layout or rulebook text appears in the product |
| F-14 | Completely random cards | AC-14: every shuffle uses secure randomness, nothing is scripted or adjusted, and nobody is shown what comes next |
| F-15 | Light on phones | AC-15: the game stays within every limit in section 1.5 |
| F-16 | Smooth and correct moves | AC-16: every accepted move happens exactly once, and all players end up seeing the same table |
| F-17 | Fun and worth replaying | AC-17: at game night, most players say yes to "Would you play again?", and a rematch takes one tap |
| F-18 | Friendly for friends | AC-18: first-time players can join and play without help, and teasing features can be turned off |
| F-19 | Host from a phone | AC-19: one Android phone hosts a full offline game with no laptop; iPhone hosting is offered only if its trial succeeds |
| F-20 | Handles real-life situations | AC-20: every situation in the companion document has a passing test or a recorded real-device result |

### 1.2 Decisions

| Topic | Decision | Reason |
|---|---|---|
| Framework | Next.js 16 with React 19 for screens and server | Your choice; one app, one command and one codebase |
| Language | JavaScript everywhere | Next.js runs on Node.js, so both parts share the same game code |
| Screens | Next.js App Router, with interactive game screens | Clear structure, automatic code splitting and simple page links |
| Server | A Next.js custom server that also holds the live game connections | Next.js has no built-in way to accept WebSocket connections, so they attach to the same server |
| Installed versions | The same screens are also exported as static files for the Windows folder and phone app | Next.js is about 199 MB installed, which is too heavy to ship to a phone; the same game server serves the exported files |
| Live connection | WebSocket, using `ws` | Instant two-way updates |
| QR codes | `qrcode`, created in the host's browser and loaded only there | Works offline, and the Wi-Fi password never reaches any server |
| Who decides moves | Always the server | Prevents cheating and settles simultaneous taps |
| Storage | Room snapshots in files; preferences in the browser | No database needed |
| Accounts | None | Fewer steps |
| Bluetooth | Not included | Browsers can't host this way, and iPhone Safari lacks support |
| Node version | Code must run on Node 24 | The phone plugin runs Node 24.5; this laptop has Node 26 |
| Phone app | Capacitor wrapper with a Node plugin, used only in Part G | Reuses the same game instead of rebuilding it |
| Test tools | Node's built-in tests, plus Playwright for browser tests | Used only during development; never sent to players |
| Playable cards | The server tells each phone which of its cards are playable | One set of rules, so the screen and server can't disagree |
| Supported browsers | Current and previous major versions of Chrome, Safari, Edge and Firefox | Adjust after U2 if a friend's phone is older |

### 1.3 Where the game runs

| Situation | Network | Host |
|---|---|---|
| Small group, no internet | One phone's hotspot | A laptop connected to that hotspot; later, a phone app |
| Large group, no internet | A Wi-Fi router, which needs no internet | Laptop or phone app |
| Friends in different places | Internet | Online server |

**Note:** Don't rely on the Windows laptop's own hotspot. Third-party guides say it is limited to 8 devices and normally needs an internet connection.

### 1.4 Planned folders

| Folder | Holds |
|---|---|
| `src/engine/` | Cards, turns, rules and scoring; knows nothing about networks or screens |
| `server.js` | Starts Next.js and the live game connections together |
| `src/server/` | Rooms, connections and saving |
| `src/app/` | Next.js pages: Home, Room and How to play |
| `src/components/` | Screens, cards, hand, players and reactions |
| `src/client/` | Connection, animation and sound code used by the screens |
| `src/styles/` | Colours, spacing and screen styles |
| `public/` | Icons and sounds |
| `test/` | Engine, server and full-game browser tests |
| `mobile/` | Android and iPhone app wrapper, added in Part G |

**Next.js rules for this project**
1. Every page must work in both forms: the full Next.js server and the exported files. So pages avoid Next.js features that need a server for each visit.
2. Room links use one Room page with the code in the link, because exported pages can't be created for unknown room codes.
3. All game actions use the live connection. Next.js pages and routes never keep their own copy of a room, because it could differ from the real one.
4. The game engine and live server use plain JavaScript that runs directly in Node, because Next.js doesn't process custom server files.
5. Real games always use the production build, never development mode.
6. No internet use at runtime: usage reporting is off, and fonts are on the phone or stored locally.
7. One live connection exists per tab and is kept outside the screen components, so changing screens can't create a second one.

### 1.5 Performance limits

These are our own starting targets, except the 200 ms response limit, which matches web.dev's "good" level. U17B measures them on real phones. Changing a limit needs your approval.

| Area | Limit for a player's phone |
|---|---|
| Download | 500 KB or less in total, compressed, including card art and sounds |
| Storage | 1 MB or less for the website: name, seat, sound choice and saved presets |
| Memory | 30 MB or less of JavaScript memory, with no steady growth over 10 rounds |
| First screen | Ready within 2 seconds on a healthy local network |
| Tap response | Visible reaction within 100 ms; full response within 200 ms |
| Animation | 60 frames per second as the target, with at least 95% of frames on time on a mid-range phone |
| Waiting for a turn | No running animations and almost no processor use |
| Battery and heat | No heat warning or slowdown in 30 minutes; 5% battery or less at medium brightness |

**Host device:** 300 MB or less of server memory with the full Next.js server, or 150 MB or less with the exported version, for one 15-player room; saved games use 10 MB or less. A phone acting as both hotspot and host will use more battery than a player's phone, so U22 measures it separately. The installed Android app will also be larger than the website because it contains Node.

### 1.6 Deck contents

Each row is one deck. Extra decks are added whole. Names and art are original.

| Deck | Coloured cards, for each of 4 colours | Wild cards | Total |
|---|---|---|---|
| **Classic** | One 0; two each of 1–9, skip, reverse and +2 | Four wild, four wild +4 | 108 |
| **Brutal** | Everything in Classic, plus two +4 and two "skip everyone" | Classic wilds, plus four wild +6 and four wild +10 | 132 |
| **Two-Sided, light side** | One 0; two each of 1–9, +1, skip and reverse; one flip | Four wild, four wild +2 | 112 |
| **Two-Sided, dark side** | One 0; two each of 1–9, +5, "skip everyone" and reverse; one flip | Four wild, four "draw until colour" | The same 112 cards |

- Light and dark sides are paired randomly for every game, so nobody can memorise them.
- Reverse sides stay hidden from everyone until a flip. This keeps upcoming cards and hands secret.
- "Draw until colour" can't be stacked.

### 1.7 Experience principles

1. **Clean first:** one clear focus at a time, which is the card pile and whose turn it is.
2. **Fun at the right moments:** save big effects for big plays; keep ordinary turns quick.
3. **Nobody waits for decoration:** animations never block the next move.
4. **Laugh together:** celebrate comebacks and close finishes; never shame the loser.
5. **Replay because it's fun:** no ads, streak pressure, paid rewards or nagging notifications.
6. **Honest luck:** never help, punish or set up a player behind the scenes.

---

## 2. Implementation

## Part A: Foundations

### U1. Project setup
**Goal:** one command starts an empty Wildpile page in Next.js. **Size:** M
**Files:** `package.json`, `next.config.js`, `server.js`, `src/app/layout.jsx`, `src/app/page.jsx`, `test/server/start.test.js`, `README.md`

1. Prepare the project
   a. Set the Node version and mark the project as private.
   b. Add Next.js, React with its browser package (`react-dom`), `ws` and `qrcode` as the only runtime packages, at fixed versions.
   c. Add commands for development, build, export, start and test.
   d. Set up version history (Git) after your approval, so any unit can be undone. Save points are made only when you ask.
2. Start a basic server
   a. Start Next.js and the live connection from one custom server.
   b. Make the same server able to serve the exported pages, and only files from the export folder.
   c. Allow the port to be changed, and show a clear message if it is in use.
   d. Allow phones on the local network to open the development version.
3. Check that Next.js fits the limits
   a. Measure the empty app's download, browser memory and server memory.
   b. Record how much of each limit is left for the game.
   c. Turn off usage reporting and confirm the running app makes no internet requests.
4. Write short start instructions in the README

**Needs you:** approval to turn on Git in this folder.
**Tests:** page loads; an unknown page returns "not found"; private project files can't be read; both the full and exported versions start.
**Decision point:** if the empty app uses more than 250 KB of the 500 KB download limit, stop and ask you before continuing.
**Verify:** `npm test` passes, and the page opens on the laptop in both versions.

### U2. Real-phone connection test
**Goal:** test the riskiest assumption before building the game. **Size:** S · **Depends on:** U1
**Needs you:** at least one Android phone and one iPhone, if available.
**Files:** `server.js`, a temporary Next.js test page

1. Prepare the test page
   a. Show whether the live connection is working.
   b. Show how long a tap takes to reach the server and return.
2. Test the network setups
   a. Android hotspot with the laptop joined to it.
   b. iPhone hotspot with the laptop joined to it.
   c. A Wi-Fi router with its internet unplugged.
3. Test what usually goes wrong
   a. Turn mobile data on and off.
   b. Lock a phone for one minute, then reopen it.
   c. Check the Windows Firewall prompt.
   d. Check whether the hotspot stops devices from reaching each other.
   e. Check whether the phone sharing the hotspot can itself join the game.
   f. Check whether phones warn about "no internet" or leave the Wi-Fi, and how to stay connected.
   g. Check whether the phone shares its hotspot without mobile data or a SIM signal.
4. Record the results
   a. Write each phone, setup and result under Findings.
   b. Remove the temporary page.

**Decision point:** if a hotspot blocks devices from reaching each other, mark that setup unsupported and use another phone or a router.
**Verify:** every phone you have available exchanges messages with the laptop without internet. If Android or iPhone is missing, record it as untested and finish it before U19 passes.

---

## Part B: Game engine

### U3. Cards, decks and dealing
**Goal:** create, shuffle and deal cards correctly for any group. **Size:** M · **Depends on:** U1
**Covers:** AC-5, AC-6, AC-14
**Files:** `src/engine/cards.js`, `src/engine/deck.js`, `test/engine/deck.test.js`

1. Define cards
   a. Four colours, numbers, skip, reverse, draw cards and wild cards.
   b. Give every physical card a unique ID, including duplicates.
2. Build decks
   a. Describe the section 1.6 decks as data, starting with Classic; U7 adds the other two.
   b. Add whole decks until there are enough for all hands plus a reserve.
   c. Set the reserve at the larger of 20 cards or 3 per player.
   d. Example: 15 players × 11 cards + 45 reserve = 210, so two 108-card decks are used.
3. Shuffle and deal
   a. Shuffle the full deck with an unbiased method and Node's secure random numbers.
   b. Make a fresh shuffle for every round and every reshuffle.
   c. Choose the first player randomly by default.
   d. Start each round on a number card; if another type appears, return it and shuffle again.
   e. Never adjust cards based on who is winning, losing or new.
   f. Allow repeatable shuffles only in automated tests; real games must be unable to turn them on.
4. Handle an empty draw pile
   a. Keep the top discard and shuffle the rest back in.
   b. If there are still no cards, draw what is available and continue.

**Tests:** 2 and 15 players; 1, 7, 11 and 25 cards; empty pile; no missing or duplicate cards; over 100,000 shuffles, each card reaches each position about equally often, within a limit that won't fail by chance.
**Verify:** `npm test` passes for all deck and fairness cases.

### U4. Turns, basic play and round end
**Goal:** complete a basic game without screens. **Size:** M · **Depends on:** U3
**Files:** `src/engine/game.js`, `src/engine/turns.js`, `test/engine/game.test.js`

1. Manage turns
   a. Start with a random player, then use the winner, next player or random choice for later rounds.
   b. Apply skip and reverse.
   c. Treat reverse as skip when two players remain.
2. Accept or reject moves
   a. Match by colour, number or symbol.
   b. Ask for a colour after a wild card.
   c. Give a plain reason when a move is rejected.
3. Handle drawing
   a. Draw one, then play it or pass.
   b. Apply draw penalties and move to the correct player.
4. End a round
   a. If the final card is a draw card, settle its penalty or stack before scoring.
   b. Give the win before any hand swap or flip from that final card.
   c. If nobody can play and no cards can be drawn for a full lap, end the round; the smallest hand wins, and ties are shared.
   d. Record finishing order and prepare the next round.

**Tests:** out-of-turn moves, cards the player doesn't hold, two-player reverse, last-card effects, stalemate and ties.
**Verify:** automated games finish, and the total card count never changes.

### U5. House Rules
**Goal:** let each group choose its rules without conflicts. **Size:** M per step; build one step at a time · **Depends on:** U4
**Covers:** AC-7
**Files:** `src/engine/rules.js`, `src/engine/validate.js`, `src/engine/scoring.js`, `test/engine/rules.test.js`

1. Create the rule list
   a. Give every rule a name, simple explanation, choices and default.
   b. Use this one list for both the server and the rule picker.
   c. Reject unknown or impossible settings.
2. Add draw-card stacking
   a. Off.
   b. Same value only: +2 on +2, +4 on +4.
   c. Same or higher: +4 on +2, but not +2 on +4.
   d. Any draw card on any draw card.
   e. Optional maximum penalty.
3. Add drawing choices
   a. Draw one or draw until playable.
   b. Choose whether a drawn card can be played immediately.
   c. Choose whether a player may draw when they already have a playable card.
   d. Choose whether taking a penalty also loses the turn.
4. Add special actions
   a. Jump in with an identical card; the server accepts the first one received.
   b. 7 swaps hands; 0 passes all hands.
   c. Allow a wild +4 at any time, or only without a matching colour; challenges work only with the second choice.
   d. Play several identical cards together.
5. Add the "Last card!" call
   a. Allow players to call it and catch someone who forgot.
   b. Let the group set the penalty and catch period.
6. Add ending and knockout choices
   a. First out wins, play to last place, or play for points.
   b. Optional knockout at a chosen hand size, with 25 as the default.
   c. Require the knockout number to be higher than the starting cards.
   d. Shuffle a knocked-out player's cards back into the draw pile.
   e. Choose whether a round may finish on an action or wild card.
   f. For points, count number cards at face value, action cards as 20 and wilds as 50; default target 500, both changeable.
7. Resolve overlaps
   a. Fix one order: jump-in, stack, penalty, knockout, win check, then swaps and flips.
   b. Follow the exact results in the companion document, sections A–C.
   c. Test every pair of rules that can affect the same move.
8. Leave room for rules we haven't thought of
   a. Add an "Our own rules" note that everyone can read before and during play.
   b. Make clear that the app shows this note but can't enforce it.
   c. Suggest Just Cards when a group's rules don't fit the listed choices.

**Tests:** each choice on and off, plus combinations such as an attempted reverse during a stack, 7 as the last card, knockout during a penalty, and 25 starting cards with knockout on.
**Verify:** `npm test` passes, with at least one named test for every rule choice.

### U6. Just Cards mode
**Goal:** behave like a real deck on a table. **Size:** M · **Depends on:** U4
**Covers:** AC-8
**Files:** `src/engine/table.js`, `test/engine/table.test.js`

1. Choose the cards
   a. Pick the Classic, Brutal or Two-Sided deck once U7 adds them.
   b. Remove card types the group doesn't want.
   c. Choose starting cards, or deal by hand.
2. Add free actions
   a. Draw any number, play any card and take back your last card.
   b. Give a card to another player.
   c. Swap hands when both players agree.
   d. Reveal a card or a whole hand by choice.
   e. Shuffle the discards back in.
   f. Set the active colour and flip a two-sided deck.
   g. Mark a player as finished, end the round and deal again.
3. Add light turn help
   a. Show a turn marker that anyone can pass on.
   b. Allow reversing direction or turning the marker off.
4. Add undo
   a. Undo the most recent action and tell the whole table.
   b. Ask the group before undoing another player's action.
   c. When a draw is undone, shuffle that card back into the pile so nobody knows what comes next.
   d. Make clear that undo can't make someone forget a card they saw.
5. Protect basic fairness
   a. Nobody can view or take from another hand without permission.
   b. Show a public activity list without exposing hidden cards.

**Tests:** any-on-any play, removed card types, undo, undone draws, simultaneous actions, declined swaps, hidden information.
**Verify:** `npm test` passes, and a scripted game finishes using free actions only.

### U7. Presets and Two-Sided play
**Goal:** provide three ready-made styles. **Size:** M · **Depends on:** U5, U6
**Covers:** AC-9
**Files:** `src/engine/presets.js`, `src/engine/two-sided.js`, `test/engine/presets.test.js`

1. Classic
   a. 7 cards, simple matching and no stacking.
   b. Offer common changes from the same screen.
2. Brutal
   a. Larger draw cards, stacking, draw until playable and knockout.
   b. Use original card names and descriptions.
3. Two-Sided
   a. Give each card a light side and a harsher dark side.
   b. A flip card turns the whole table over, including hands and piles.
   c. Pair the sides randomly for each game and hide reverse sides until a flip, as set in section 1.6.
4. Custom presets
   a. Save, rename, copy and delete presets on the device.
   b. Share presets with the room.
   c. Reject damaged or outdated presets with a clear message.

**Tests:** each preset, flips in both directions, wilds during a flip, preset checks.
**Verify:** 1,000 automated games per preset finish with the correct card count. Simulated players play whenever they can; a game that exceeds a very high turn limit counts as a failure.

---

## Part C: Rooms and connections

### U8. Rooms, seats and message contract
**Goal:** let players create and join separate rooms. **Size:** M · **Depends on:** U4
**Covers:** AC-16
**Files:** `src/server/protocol.js`, `src/server/rooms.js`, `src/server/socket.js`, `test/server/rooms.test.js`

1. Agree on the messages
   a. List every message the browser and server may send.
   b. Define its fields, limits and errors.
   c. Include a version so an outdated page asks to refresh.
2. Create and join rooms
   a. Generate short codes without confusing characters such as O and 0.
   b. Handle duplicate names, full rooms and wrong codes.
   c. Let the table vote on late arrivals: keep playing or start over.
3. Give the room leader controls
   a. Change rules and seats, start the game and remove a player.
   b. Check these permissions on the server.
4. Handle moves
   a. Process one move at a time per room.
   b. Give every move an ID, so a repeated tap or resend counts only once.
   c. Apply a move completely or not at all.
   d. Number every table update; a phone that misses one requests the full current table.
   e. Reject oversized or malformed messages.
   f. Limit how fast one phone can send messages.
   g. Limit name length, remove unsafe characters and show names only as plain text.
5. Keep messages small
   a. Send only what changed during normal play.
   b. Send the full table only when joining, rejoining or correcting a mismatch.

**Tests:** player 16, bad messages, unsafe names, message floods, non-leader actions, two rooms at once, repeated moves.
**Verify:** `npm test` passes with two rooms running separately.

### U9. Private hands and rejoining
**Goal:** keep cards secret and seats safe. **Size:** M · **Depends on:** U8 · **Reviews:** security-auditor
**Covers:** AC-11, AC-12
**Files:** `src/server/views.js`, `src/server/session.js`, `test/server/views.test.js`

1. Send a personal view
   a. Send each player their own hand and only card counts for others.
   b. Never send the draw pile order.
   c. Apply the same rule to errors, activity lists and spectators.
2. Rejoin automatically
   a. Keep a private seat key in the player's browser.
   b. Send the full current view after reconnecting.
   c. Never include the seat key in links or logs.
3. Handle special cases
   a. If a seat opens in two tabs, use the newest and explain it in the old one.
   b. If the seat key is missing, let the leader approve returning to the seat. This covers cleared data, private browsing, another browser, or a changed host address.

**Tests:** inspect every message for hidden cards; refresh during a turn, penalty and colour choice.
**Verify:** `npm test` passes with zero leaked cards across a full game.

### U10. Timers, leader handover and recovery
**Goal:** keep the game moving when something goes wrong. **Size:** M · **Depends on:** U9
**Files:** `src/server/timers.js`, `src/server/store.js`, `test/server/recovery.test.js`

1. Handle slow or absent players
   a. Offer no timer, or 15 to 67 seconds.
   b. When time ends, use the safe automatic choice listed in the companion document.
   c. Let the leader skip or remove an absent player.
   d. When someone leaves or is removed, shuffle their cards back in and continue; end the round if only one player remains.
   e. Start with 47 seconds. Running out costs 2 cards.
2. Pass on leader control
   a. Let the leader choose someone else.
   b. Choose the next connected player if the leader stays away for 60 seconds.
   c. Explain that this moves the controls, not the device running the server.
3. Recover from a restart
   a. Save each move before confirming it to players, using a method that can't leave a half-written file.
   b. Restore the room when the server restarts.
   c. Detect a damaged save and explain it instead of loading bad data.
   d. Delete unused rooms after 24 hours for Nearby or 2 hours for Online.
   e. If saving fails, such as when storage is full, continue the game and warn the host that recovery is off.

**Tests:** leader disconnects, player leaves on their turn, timer and move at the same moment, restart mid-game, damaged save.
**Verify:** stop and restart the server mid-game; every player returns to the same hand.

### U11. Nearby hosting and QR joining
**Goal:** make offline joining simple. **Size:** M · **Depends on:** U2, U8
**Covers:** AC-1, AC-2
**Files:** `src/server/network.js`, `src/components/room-qr.jsx`, `test/server/network.test.js`, Windows launcher

1. Find the correct address
   a. Ignore unusable and virtual network addresses.
   b. Let the host choose when several remain.
   c. If the network address changes, show a new QR and help players return to their seats, because browsers treat it as a new website.
2. Create two QR codes
   a. Wi-Fi QR from the name and password entered by the host.
   b. Room QR that opens the correct room.
   c. Keep the Wi-Fi password on the host device and never save or log it.
   d. Show the Wi-Fi QR only for Nearby games; never send the password to the online server.
3. Provide backup joining
   a. Show a short address and room code to type.
   b. Add a "Can't connect?" guide based on U2 results.
4. Simplify laptop start
   a. Add a double-click launcher that opens the host page.
   b. Explain the Windows Firewall choice; allow private networks only.
   c. Prepare a Windows folder with the exported screens, game server and Node, so another host doesn't need to install it.
   d. Remind the host to plug in the laptop and stop it from sleeping.
   e. Give Mac and Linux hosts a one-command start.

**Tests:** no network, several networks, special characters in Wi-Fi names.
**Verify:** with internet off, a phone joins a simple test lobby using the two QR codes. U13 replaces that lobby.

---

## Part D: Screens

### U12. Visual identity and card art
**Goal:** look fresh and clearly original. **Size:** M · **Depends on:** U3 · **Reviews:** ui-reviewer
**Covers:** AC-13
**Files:** `src/styles/tokens.css`, `src/components/cards/`, `public/icons/`

1. Create the look
   a. Choose type, spacing, table colours and motion style that feel playful but uncluttered.
   b. Use a distinct palette, such as coral, teal, violet and amber.
   c. Give each colour its own shape for colour-blind players.
2. Design original cards
   a. Avoid the familiar tilted oval, logo and corner layout.
   b. Make cards readable when tightly overlapped.
   c. Design the back, dark side, wild and draw cards.
   d. Draw cards from small shared vector shapes instead of a separate image for every card.
   e. Use fonts already on the phone, or one small licensed font file.
3. Check on real phone sizes
   a. View a 7-card and a 25-card hand.
   b. Check light, dark and grayscale views.

**Verify:** you approve a sample card sheet before the remaining screens are built.

### U13. Home, join and lobby
**Goal:** get everyone into a game quickly. **Size:** M · **Depends on:** U8, U10, U11, U12 · **Reviews:** ui-reviewer
**Covers:** AC-1, AC-10
**Files:** `src/components/screens/home.jsx`, `src/components/screens/join.jsx`, `src/components/screens/lobby.jsx`, `src/app/room/page.jsx`, `src/client/connection.js`, matching styles

1. Home
   a. Show two main buttons: Play and Join.
   b. Offer "Return to game" when a saved seat exists.
2. Join
   a. Skip the code step when opened from a QR.
   b. Ask only for a name and remember it.
   c. Show useful messages for wrong, full or closed rooms.
3. Lobby
   a. Show players, connection status, the chosen preset and the room QR.
   b. Let the leader change seats, rules and starting cards.
   c. Explain why Start is unavailable.
4. Settings
   a. Keep one small menu for sound, vibration, hints, reduced effects, theme and clearing saved data.
   b. Connect each choice when its unit is built; never show a choice that does nothing.
5. Nearby and Online
   a. In version 1, Play goes straight to a Nearby room.
   b. Ask Nearby or Online only where both are available, starting with Part F.

**Verify:** a first-time tester joins without help on both a phone and a laptop, and a host reaches the lobby in 3 taps or fewer.

### U14. Rule picker
**Goal:** make many rules feel simple. **Size:** M · **Depends on:** U5, U6, U7, U13
**Covers:** AC-7, AC-9, AC-10
**Files:** `src/components/screens/rules.jsx`, `src/styles/rules.css`

1. Start simple
   a. Show Just Cards, Classic, Two-Sided and Brutal.
   b. Show starting cards and stacking as the two quick choices.
2. Hide detail behind Customize
   a. Group rules into drawing, stacking, special actions and ending.
   b. Explain each rule in one sentence with a small example.
   c. Explain conflicts immediately.
3. Keep everyone informed
   a. Show the rules summary to all players before starting.
   b. Keep it available during the game.
   c. Lock rules during a round and apply changes to the next one.
   d. Show the group's "Our own rules" note beside the rules summary.
4. Add a short "How to play" page in `src/app/how-to-play/page.jsx`
   a. Explain the basics in original words and pictures.
   b. Make it readable in under one minute.

**Verify:** starting Classic takes no rule changes, and turning on +4 on +2 works in a real game.

### U15. Game table and hand
**Goal:** play comfortably with 2–15 people. **Size:** two M slices: table, then hand · **Depends on:** U9, U10, U13 · **Reviews:** ui-reviewer
**Covers:** AC-4, AC-5, AC-16
**Files:** `src/components/screens/table.jsx`, `src/components/hand.jsx`, `src/components/player.jsx`, matching styles

1. Build the table
   a. Show top card, active colour, direction, current turn and pending penalty.
   b. Show each player's name, card count and connection.
   c. Use a compact scrolling player strip for large groups.
   d. Show the turn timer when it is on.
   e. Support portrait and landscape without losing the current state.
2. Build the hand
   a. Fan the cards and allow smooth scrolling for large hands.
   b. Highlight playable cards without relying only on colour.
   c. Tap to play, with an optional confirmation tap.
   d. Sort by colour or number.
3. Add game actions
   a. Draw, pass, choose colour, challenge and "Last card!".
   b. Show only actions available now.
4. Handle every state
   a. Loading, reconnecting, move rejected, knocked out and watching.
   b. Results, scores and "Play again".
5. Make moves feel instant and stay correct
   a. Lift the tapped card immediately while the server checks it.
   b. Return the card gently, with a reason, if the move is rejected.
   c. If several moves arrive together, shorten the animations and catch up to the real table.
6. Handle the browser safely
   a. Ask before the Back button leaves a game.
   b. If a screen crashes, keep the seat and offer one-tap reload.
   c. If an old page can't load a file after an update, refresh once and rejoin.

**Verify:** play full games at small-phone, tablet and laptop sizes with 2 and 15 players.

### U16. Just Cards controls
**Goal:** make free play as easy as handling real cards. **Size:** S · **Depends on:** U6, U15
**Covers:** AC-8
**Files:** `src/components/screens/free-table.jsx`, matching styles

1. Put draw, play and pass in easy reach
2. Place give, swap, reveal, reshuffle, set colour, flip and undo in one small menu
3. Show who did what in a short activity list
4. Give the leader clear controls to choose cards, end the round and deal again
5. Ask for confirmation only when an action affects someone else's hand or ends the round

**Verify:** a group finishes a round using its own spoken rules.

### U17. Animation, sound and accessibility
**Goal:** make play smooth, clear and inclusive. **Size:** M · **Depends on:** U15 · **Reviews:** ui-reviewer
**Covers:** AC-10
**Files:** `src/client/motion.js`, `src/client/audio.js`, `public/sounds/`, screen styles

1. Add short, smooth transitions
   a. Cover dealing, playing, drawing, passing, flipping and moving between screens.
   b. Aim for 150–300 ms for ordinary moves and under 1 second for big moments.
   c. Move and fade cards using the browser's low-cost effects; avoid live blur, video and constant background motion.
   d. Never make players wait for an animation.
   e. Respect the phone's reduced-motion setting.
2. Add original or properly licensed sounds
   a. Provide a mute button.
   b. Start sound only after the player taps.
   c. Add light vibration where supported; the game must feel complete without it, especially on iPhone.
3. Support more players
   a. Keyboard play, screen-reader labels and clear focus.
   b. Large tap targets and readable contrast.
4. Handle phone screens
   a. Keep the screen awake where the browser allows it; this needs HTTPS, so it won't work on a plain Nearby address.
   b. For Nearby games, suggest a longer screen timeout once and make it easy to dismiss.
   c. Otherwise rejoin immediately when the player returns.

**Verify:** keyboard-only play works, automated accessibility checks pass, and animation meets the section 1.5 limit on a mid-range phone.

### U17A. Fun and friendly moments
**Goal:** make people laugh and want one more round, without clutter. **Size:** M · **Depends on:** U15, U17 · **Reviews:** ui-reviewer
**Covers:** AC-17, AC-18
**Files:** `src/components/moments.jsx`, `src/components/reactions.jsx`, `src/components/screens/results.jsx`, `src/engine/awards.js`, `src/server/protocol.js`, matching styles

1. Celebrate big moments
   a. Give special treatment to large stacks, reverses between rivals, last-card calls, narrow catches and wins.
   b. Show one effect at a time and keep the table readable.
   c. Vary the short messages so they don't feel repetitive.
2. Let friends react
   a. Add a small set of emoji and friendly teasing phrases.
   b. Limit repeated reactions, and let each player mute them.
   c. Let the leader turn reactions off for the room.
3. Make each player feel present
   a. Offer simple original avatars and colours that need no uploads.
   b. Give a gentle nudge when it is someone's turn.
4. End rounds well
   a. Show light-hearted awards such as "Biggest comeback" and "Stack survivor".
   b. Base awards only on what really happened in the round.
   c. Keep a scoreboard for tonight's room.
   d. Offer a one-tap rematch with the same friends and rules.
5. Keep rounds fresh
   a. Offer an optional "Surprise rule" chosen randomly before a round and shown to everyone.
   b. Keep it off by default and let the leader redraw it.
6. Welcome new players
   a. Show a short hint only the first time a card type appears.
   b. Explain rejected moves in friendly words.
   c. Allow every hint to be turned off.

**Tests:** reaction limits, mute, correct awards, rematch with someone missing, surprise rules that conflict.
**Verify:** play three rounds with everything on, then with reactions off; both stay readable and rematch takes one tap.

### U17B. Light, cool and fast
**Goal:** protect battery, memory and storage. **Size:** M · **Depends on:** U17, U17A
**Covers:** AC-15
**Needs you:** a mid-range or older Android phone, and an iPhone if available.
**Files:** `test/performance/`, any screen or server file that misses a limit

1. Add automatic checks
   a. Fail the tests if the total download exceeds 500 KB.
   b. Measure memory after 1 and 10 rounds to find leaks.
   c. Check that nothing keeps animating while the table is idle.
2. Reduce waiting work
   a. React to server messages instead of repeatedly asking for updates.
   b. Update only the cards and players that changed, and run animations outside React's screen updates.
   c. Stop animation, sound and countdown work when the page is hidden.
   d. Show only visible parts of long hands and player lists when needed.
3. Limit saved data
   a. Keep a fixed number of activity entries.
   b. Remove finished rooms, old seats and outdated files.
   c. Offer "Clear Wildpile data" in settings.
   d. Load the QR maker, rule picker and results only when needed.
   e. Let phones reuse downloaded files, and refresh them only after an update.
4. Add a lighter mode
   a. Remove optional effects while keeping every game action.
   b. Switch to it when animation repeatedly runs slowly, and let the player change it back.
5. Measure on real phones
   a. Play for 30 minutes and record battery, warmth, memory and frame rate.
   b. Test Nearby play with a normal screen timeout and with the screen kept on. Test the browser's screen-awake feature again in U21.
   c. Fix the biggest cause first, then repeat the full measurement.

**Verify:** every player-phone limit in section 1.5 passes, with the phone model and results recorded under Findings.

---

## Part E: Prove version 1

### U18. Automated full games
**Goal:** catch failures before friends do. **Size:** M · **Depends on:** U1, U3–U17B · **Reviews:** reviewer, security-auditor
**Covers:** AC-20
**Files:** `test/e2e/`, `test/simulation/`, `test/scenarios/`

1. Run browser games in Chromium, WebKit and Firefox
   a. Join, choose rules, play, reconnect and finish.
2. Run simulated games
   a. Use random players, hand sizes and valid rules.
   b. Check card totals, turns and endings after every move.
   c. Save the starting number of any failed game so it can be repeated.
   d. Compare every player's final table with the server and require an exact match.
   e. Repeat, delay and drop messages to prove that moves aren't lost or counted twice.
3. Run the 15-player test
   a. Add delayed connections and random disconnects.
   b. Aim for visible updates within 200 ms on a healthy local network.
4. Block all internet access and confirm nothing external is requested
5. Run the companion document
   a. Give each automatic situation a test that uses its ID.
   b. Check the nine "always true" rules after every simulated move.
   c. Run the main journeys on both the full Next.js server and the exported version.
   d. Turn every future bug into a new situation and test.

**Verify:** all tests pass, 10,000 simulated games finish, and AC-1, AC-2, AC-5 to AC-12, and AC-14 to AC-16 have evidence, and every automatic situation due by this unit passes. The others are proved later: AC-20 as each remaining unit finishes, AC-3 in U21, AC-4, AC-17 and AC-18 in U19, AC-13 in U25, and AC-19 in U22–U23.

### U19. Real game night
**Goal:** confirm that it is actually fun and easy. **Size:** S · **Depends on:** U18
**Covers:** AC-4, AC-17, AC-18
**Needs you:** friends, with at least one Android phone, one iPhone and one laptop.

1. Play three rounds
   a. Classic with stacking changed.
   b. Just Cards with your own rules.
   c. Brutal or Two-Sided.
2. Watch without helping
   a. Time how long joining takes.
   b. Note confusion, arguments, wrong taps and disconnects.
   c. Note when people laugh, get bored or look away.
3. Ask three quick questions
   a. "Would you play again?"
   b. "What was the best moment?"
   c. "What was annoying or slow?"
4. Try every companion-document situation marked Device or Both whose unit comes before U19
5. Fix the most important problems and repeat the affected test

**Decision point:** version 1 is complete when your group can finish without technical help and most players want another round. If they don't, improve U17A before moving to online play.
**Verify:** Android, iPhone and laptop players finish an offline game together, with devices and results recorded under Findings. If fewer than 15 people attend, record the real number; the 15-player result then remains simulated.

---

## Part F: Online

### U20. Online safety
**Goal:** make the same server safe for the public internet. **Size:** M · **Depends on:** U18 · **Reviews:** security-auditor
**Files:** `src/server/config.js`, `src/server/limits.js`, `test/server/security.test.js`

1. Protect rooms
   a. Tighten the U8 limits for public use, including room creation and joins.
   b. Slow down room-code guessing.
   c. Accept live connections only from the Wildpile website.
2. Protect players
   a. Require HTTPS.
   b. Recheck names, notes and every other player-written text for unsafe content.
   c. Collect no accounts, contacts or location.
   d. Delete expired rooms.
3. Prepare operation
   a. Add a health check to the custom server, and clear logs without cards, seat keys or passwords.
   b. Set limits on rooms and memory.
   c. Finish or save games when the server restarts.

**Verify:** security tests pass, with no unresolved high-severity findings.

### U21. Online launch
**Goal:** let friends play from different places. **Size:** M · **Depends on:** U20
**Covers:** AC-3
**Needs you:** choose hosting and a domain, create those accounts, and approve any cost and publication.

1. Choose hosting
   a. Compare current price, region, WebSocket support and sleep behaviour.
   b. Choose a host that runs a continuous Node server. Vercel doesn't run Next.js custom servers, and its own WebSocket feature is reported to be in beta.
   c. Start with one server; add more only when real use requires it.
2. Prepare a private test site
   a. Set up HTTPS, saved storage and health checks.
   b. Test on two mobile networks and one Wi-Fi network.
3. Add online conveniences
   a. Share a link using the phone's share menu.
   b. Allow adding Wildpile to the home screen.
   c. Explain that this home-screen website can't host an offline room.
4. Release after your approval
   a. Test creating, joining and finishing a game on the live site.
   b. Keep the previous version ready for rollback.
5. Look after the live game
   a. Get an alert when the site is down or errors rise.
   b. Set a spending limit or cost alert.
   c. Apply security updates and retest a full game after each one.
   d. Give players a simple way to report a problem.

**Verify:** three devices on different networks finish a game, including one reconnect.

---

## Part G: Phone apps

### U22. Android hosting trial
**Goal:** prove that a phone can host before building the full app. **Size:** S · **Depends on:** U19
**Covers:** AC-19
**Needs you:** an Android phone, and approval to install Android build tools on this laptop.
**Files:** minimal app under `mobile/`

1. Check the tools
   a. Recheck the Node plugin's licence, cost, maintenance and supported versions.
   b. Confirm Google Play compatibility.
   c. Allow the app to open its own local game address, and nothing wider.
2. Run the existing game server with the exported Next.js screens inside a minimal Android app
3. Test with the same phone providing the hotspot
   a. Two, five and as many real players as the hotspot permits.
   b. A 30-minute game, tracking battery, heat, memory, app size and delay.
   c. Screen lock, app switching and an incoming call.

**Decision point:** continue if a 30-minute game stays stable. If not, keep laptop hosting and reconsider the phone runtime before spending more time.
**Verify:** one Android phone provides the hotspot, hosts and plays a complete game.

### U23. Android app
**Goal:** provide one-tap offline hosting. **Size:** M · **Depends on:** U22 · **Reviews:** ui-reviewer, security-auditor
**Covers:** AC-19
**Needs you:** two Android phones, a Google Play developer account for store release, and safe storage for the app's signing key.
**Files:** `mobile/`, shared screens where needed

1. Package the shared game
   a. Use the same engine, server and screens; don't create a second copy.
   b. Start and stop the server cleanly.
2. Simplify hosting
   a. Offer Nearby and Online.
   b. Guide the user to hotspot settings, since the app may not be allowed to turn it on.
   c. Keep hosting active with a visible notification.
3. Finish the app
   a. Add icon, splash screen, back-button behaviour and safe-area spacing.
   b. Request only necessary permissions.
   c. Handle app updates without losing presets.
4. Create a test build and check it on several Android phones
5. Prepare for Google Play
   a. Back up the signing key, because future updates depend on it.
   b. For a new personal account, plan a closed test with at least 12 people for 14 days in a row.
   c. Wait for the U25 legal check before any store submission, including the closed test.

**Verify:** install, host, play, close and reopen successfully on at least two Android phones.

### U24. iPhone app
**Goal:** offer the same hosting on iPhone, if practical. **Size:** M · **Depends on:** U23
**Needs you:** a Mac or a cloud build service, plus an Apple developer account for App Store release.

1. Repeat the hosting trial on an iPhone
   a. Test local-network permission and personal hotspot.
   b. Test locking, calls and app switching.
2. Set honest limits
   a. Tell hosts to keep Wildpile open if iPhone pauses it.
   b. Restore the room after an interruption.
3. Package and test the shared game

**Decision point:** if hosting is unreliable, release an iPhone app for joining and online play, or keep using Safari.
**Verify:** an iPhone hosts a complete game, or the limited version is approved by you.

---

## Part H: Release and growth

### U25. Legal and public release
**Goal:** reduce legal and launch risks. **Size:** S · **Depends on:** U19; repeat the release steps for web and each app
**Covers:** AC-13
**Needs you:** a lawyer's review and your release approval.

1. Check the name
   a. Search trademark registers in intended countries.
   b. Check app stores, domains and social names.
2. Check all content
   a. Search the product and listings for protected names and phrases.
   b. Record the source and licence of every font, icon and sound.
   c. Write all rules in original words.
3. Get advice
   a. Ask an intellectual-property lawyer to review the name, cards and listing.
   b. Ask about privacy and children's rules in the countries where it will be offered.
   c. Pause public release if they identify a serious concern.
4. Prepare release material
   a. Privacy page, support contact, screenshots and store descriptions.
   b. Publish only after your explicit approval.

**Verify:** every item is checked, and the legal review is recorded.

### U26. Later features
**Goal:** add only what real players ask for. Plan each item separately.

1. Computer players for practice or empty seats
2. Large shared table on a TV or laptop
3. Tournament scores and player history
4. More languages
5. Custom card designer
6. Team play

---

## 3. Test coverage summary

| Scenario | Engine | Server | Browser | Real devices | Units |
|---|---|---|---|---|---|
| Correct cards and dealing | ✓ | | | | U3 |
| All rules and combinations | ✓ | | ✓ | | U5, U7, U14, U18 |
| Just Cards | ✓ | | ✓ | ✓ | U6, U16, U19 |
| Hidden cards stay private | | ✓ | ✓ | | U9, U18 |
| Random and fair shuffling | ✓ | | | | U3 |
| Moves never lost or repeated | ✓ | ✓ | ✓ | | U8, U15, U18 |
| Smoothness, memory, battery and heat | | ✓ | ✓ | ✓ | U17, U17B, U22 |
| Fun, rematch and friendliness | | | ✓ | ✓ | U17A, U19 |
| Disconnect and return | | ✓ | ✓ | ✓ | U9, U10, U19 |
| No-internet play | | ✓ | ✓ | ✓ | U2, U11, U18, U19 |
| 15 players | ✓ | ✓ | ✓ | If available | U3, U15, U18 |
| Online play | | ✓ | ✓ | ✓ | U20, U21 |
| Phone hosting | | | | ✓ | U22–U24 |
| Rule conflicts, stalemates and ties | ✓ | | | | U4, U5, U7 |
| Player leaves mid-round | | ✓ | ✓ | ✓ | U10, U18, U19 |
| Android, iPhone and laptop together | | | | ✓ | U19 |
| Every listed situation | ✓ | ✓ | ✓ | ✓ | U18, U19 and the unit shown for each |

## 4. Order of work

1. **U1 → U2:** test real phones first, because the offline idea depends on it.
2. **U3 → U4 → U5 → U6 → U7:** finish the game rules before relying on them in screens.
3. **U8 → U9 → U10 → U11:** make rooms private and recoverable.
4. **U12 → U13 → U14 → U15 → U16 → U17 → U17A → U17B:** build the player experience, then make it light.
5. **U18 → U19:** complete version 1.
6. **Part F or Part G:** either can come next. Online first is recommended because it needs no app installation.
7. **U25:** complete steps 1–3 before sharing the online link publicly or submitting to any app store. A private U21 test with friends can happen first.

## 5. Milestones

| Milestone | After | What you can do |
|---|---|---|
| M1: Connection proven | U2 | See phones talk to the laptop offline |
| M2: Rules proven | U7 | Run complete automated games |
| M3: First playable | U15 | Play House Rules games with friends |
| M4: Version 1 | U19 | Hold a full offline game night |
| M5: Online | U21 | Play from different places |
| M6: Pocket host | U23 | Host without a laptop |

## 6. Risks and fallback

| Risk | Level | Response |
|---|---|---|
| A hotspot allows too few devices | High | Use a router for large groups; show this advice before hosting |
| A hotspot blocks devices from reaching each other | Medium | Find it in U2; use another phone or a router |
| Rule combinations create stuck games | High | One fixed order, pair tests and 10,000 simulated games |
| Phone app can't host reliably | Medium | Small trial in U22; keep laptop and online hosting |
| Host device closes or loses power | Medium | Save every move and restore on the same device |
| Similarity complaint from a rights holder | High for public release | Original identity and lawyer review; public release waits for U25 |
| Scope grows too quickly | Medium | Keep extra ideas in U26 until version 1 is proven |
| Effects make phones hot or slow | Medium | Limits in section 1.5, lighter mode and 30-minute phone tests |
| True randomness feels unfair | Medium | Real shuffles can produce streaks; explain this and never secretly adjust cards |
| Laptop owner could inspect the server's saved cards | Low among friends | Nothing in the game shows them; use online hosting when nobody should have that access |
| Teasing annoys someone | Low | Friendly phrases only, with personal mute and room-wide off |
| Laptop sleeps during a game | Medium | Remind the host in U11; restore from the last saved move |
| Phone screens lock during Nearby games | Medium | Browser screen-awake needs HTTPS; suggest a longer timeout and rejoin instantly |
| Next.js uses too much of the download or memory limit | Medium | Measure it in U1 before building; use exported screens and load extras only when needed |
| Full and exported versions behave differently | Medium | Same screens, engine and server; run the main journeys on both |

**Rollback:** with Git set up in U1, a unit can be undone along with any later units that depend on it. Online releases keep the previous version ready.

## 7. Not included

- Bluetooth
- Accounts, payments, ads or betting
- Voice or video chat
- Public matchmaking with strangers
- Moving a live offline room to another host device
- Anything using the UNO name, logo, artwork or rulebook text

## 8. What is needed from you

| When | What |
|---|---|
| Now | Approve or change this plan |
| U1 | Approval to turn on Git in this folder |
| U2 | Android phone and iPhone for a short connection test |
| U12 | Approve the card style |
| U17B | A mid-range or older phone for a 30-minute heat and battery test |
| U19 | Friends for a game night, with Android, iPhone and laptop |
| U21 | Hosting, domain and cost approval |
| U22 | Approval to install Android build tools |
| U23 | Google Play account, a safe place for the signing key, and 12 testers for 14 days if the account is new and personal |
| U24 | Mac or build service, and Apple account |
| U25 | Lawyer review and release approval |

## Findings

Read on 2026-12-25. Rows marked "official page" were read directly. The laptop version was checked locally. The rest came from search results or partial page extracts, so recheck them at the unit named.

| Finding | Source | Recheck |
|---|---|---|
| This laptop has Node 26.15.1 | Local check | U1 |
| Phone plugin supports Android and iPhone and runs Node 24.5.0 | https://capawesome.io/docs/sdks/capacitor/nodejs/ | U22 |
| iPhone Safari doesn't support Web Bluetooth | https://caniuse.com/web-bluetooth | Not needed |
| Android hotspot limit depends on hardware and carrier | https://source.android.com/docs/core/connect/wifi-softap | U2 |
| iPhone hotspot users report about 5–10 devices, sometimes fewer | https://discussions.apple.com/thread/253403899 | U2 |
| Windows hotspot is reported to allow 8 devices | https://connectify.me/blog/virtual-router/windows-hotspot-device-limit/ | U2 |
| Offline-page features need a secure connection, which a plain local address lacks | https://developer.mozilla.org/docs/Web/Security/Defenses/Secure_Contexts | U2, U17 |
| Moving and fading are the cheapest animations; `will-change` should be used sparingly | https://web.dev/articles/animations-guide | U17 |
| Continuous animation and frequent timers waste power; idle use should be close to zero | https://webkit.org/blog/8970/how-web-content-can-affect-power-usage/ | U17B |
| A response within 200 ms is rated good | https://web.dev/articles/inp | U17B |
| Node's secure `randomInt` avoids uneven results (official page) | https://nodejs.org/api/crypto.html | Not needed |
| Browser screen-awake needs a secure connection (official page) | https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API | U17, U21 |
| New personal Google Play accounts need a closed test with 12 testers for 14 days (official page) | https://support.google.com/googleplay/android-developer/answer/14151465 | U23 |
| Phone Node plugin is MIT licensed, version 0.4.0, and needs Capacitor 9; still early, so the U22 trial matters | npm registry | U22 |
| iPhone vibration support is listed as missing, though one report disagrees | https://caniuse.com/mdn-api_navigator_vibrate | U17 |
| Next.js 16.5.3 is current, needs Node 20.9 or newer, and is about 199 MB unpacked | npm registry | U1 |
| Next.js supports a custom server, but not together with its smaller "standalone" package (official page) | https://nextjs.org/docs/app/guides/custom-server | U1 |
| Next.js can export static pages, without features that need a server per visit (official page) | https://nextjs.org/docs/app/guides/static-exports | U1 |
| Next.js doesn't offer its own WebSocket connection feature | https://vercel.com/docs/functions/websockets | U21 |
| Game methods aren't covered by copyright, but artwork and written expression can be | https://www.copyright.gov/register/tx-games.html | U25 |
| A similar Roblox game was reportedly removed after a Mattel complaint | https://dexerto.com/roblox/where-is-unofficial-on-roblox-game-missing-after-dmca-strike-2179720 | U25 |

### Version 1 results, measured on this laptop on 2026-12-25

| Check | Result | Limit |
|---|---|---|
| Engine and server tests | 104 passed | all |
| Browser tests: Chromium, WebKit, Firefox, full and exported builds; every style and special rule | 57 passed | all |
| Joining through the laptop's Wi-Fi address, tested from the same laptop | 0.2 to 0.5 seconds | 2 seconds |
| Simulated full games | 10,000 random games plus 3,000 preset games finished | 10,000 |
| 15 players with random dropouts and repeated messages | Nothing lost or counted twice; 95% of moves answered within 5 ms | 200 ms |
| Download in a full game | 192 KB | 500 KB |
| JavaScript memory after 1 and 10 rounds | 4.4 MB and 4.8 MB | 30 MB |
| Busy time while waiting for a turn | 0.05%, no running animation | almost none |
| Menu response; first opening of the rules panel | 17 ms; 28 ms | 100 ms; 200 ms |
| Host memory with 15 players: full server; portable folder | 180 MB; 140 MB | 300 MB; 150 MB |

Later the same day: signature moments for every action card (`src/client/moments.js`), one launcher for local and online play (`Start Wildpile.cmd`, `src/server/tunnel.js`), and layouts for tablets and desktops. Rerun: 113 fast tests and 58 browser tests passed; full download 196 KB. The online choice was tested with a stand-in for Cloudflare, not a real address.

Battery, heat, frame rate and joining from a real phone are not measured yet.

## Errors encountered

| Error | Attempt | Resolution |
|---|---|---|
| The host was sent back to Home after creating a room | 1 | The address bar updates late in Next.js; read the code with `useSearchParams` |
| The exported build overwrote the full build | 1 | The full build now uses `.next-server` |
| Nobody could open a room after 20 abandoned ones | 1 | The oldest empty room without a running game is closed |
| Windows sometimes refused to save a room | 1 | Short retry in `store.js` |
| Panels took 520 ms to open the first time | 1 | React delays `next/dynamic` parts; use `on-demand.jsx` |

## Handoff

- **Next:** try version 1 on real phones (U2), then game night (U19).
- **Skill:** execute, one unit at a time.

## Update: pacing and name

The game is now called Wildpile, everywhere: screens, launcher, settings (`WILDPILE_…`), saved data on phones and file names.

Measured with 150 simulated rounds for each style and table size, at 7 seconds a turn:

| | Before | After |
|---|---|---|
| Longest round | 146 minutes (Brutal, 15 players) | under 20 minutes |
| Quickest 5% with 2 players, Classic | 1.4 minutes | 2.9 minutes |
| Quickest 5% with 2 players, Brutal | 0.7 minutes | 2.3 minutes |
