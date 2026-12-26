# Wildpile: situations and edge cases

Companion to the [implementation plan](2026-12-25-wildpile-plan.md). Each row says what must happen, which unit handles it, and how it is proved.

**Proof types:** **Auto** = automated test. **Device** = checked on real phones, laptops or networks. **Both** = both.

No list can contain every possible situation. The rules below cover unknown ones, and every new bug becomes a new row.

## Always true

These nine checks run after every simulated move.

1. The total number of cards never changes during a round.
2. Every card is in exactly one place.
3. In turn-based play, exactly one player has the turn.
4. No player receives another player's hidden cards or the draw pile order.
5. A rejected move changes nothing.
6. The same move is never counted twice.
7. The game is never stuck: someone can act, or the round has ended.
8. Every connected player ends up with the same public table.
9. Scores and awards match the recorded moves.

## Automatic choices when time ends

| Waiting for | Automatic choice |
|---|---|
| A normal turn | Draw by the room's rule, then pass |
| Playing or keeping a drawn card | Keep it and pass |
| Taking or stacking a penalty | Take the penalty |
| Choosing a colour | Random colour |
| Choosing a player to swap with | Random active player |
| Challenging a +4 | Don't challenge |

---

## A. Turns and basic play

| ID | Situation | What must happen | Unit | Proof |
|---|---|---|---|---|
| S-001 | A player acts out of turn | Rejected with a friendly reason, unless it is a valid jump-in | U4 | Auto |
| S-002 | A player sends a card they don't hold | Rejected; nothing changes | U4 | Auto |
| S-003 | Reverse with two players | Works as skip | U4 | Auto |
| S-004 | Reverse when only two active players remain in a larger room | Works as skip | U4 | Auto |
| S-005 | "Skip everyone" is played | The same player goes again | U7 | Auto |
| S-006 | First card turned over isn't a number | Returned, reshuffled and replaced | U3 | Auto |
| S-007 | A wild card is played without choosing a colour | Turn waits for the colour; nobody else can play | U4 | Auto |
| S-008 | A player leaves while choosing a colour | A random colour is chosen and play continues | U10 | Auto |
| S-009 | Draw pile runs out during a draw | A fresh deck joins and old played cards are put away. With “Shuffle the played cards”, discards except the top are reshuffled instead | U3 | Auto |
| S-010 | No cards remain to draw or reshuffle | Player draws what is available, then passes | U3 | Auto |
| S-011 | Nobody can play or draw for a full lap | Round ends; smallest hand wins and ties are shared | U4 | Auto |
| S-012 | "Draw until playable" uses the whole pile | Drawing stops when no cards remain | U5 | Auto |
| S-013 | A drawn card can be played, but the rule forbids it | The card stays in hand and the turn passes | U5 | Auto |
| S-014 | A player tries to pass without drawing | Rejected unless there is nothing to draw | U4 | Auto |
| S-015 | The final card is a wild | Player wins if the room allows it; no colour is needed | U4 | Auto |
| S-016 | The final card isn't allowed as a finishing card | Rejected with the room's rule shown; player draws instead | U5 | Auto |
| S-017 | Two cards look identical | Each keeps its own identity; only the chosen one moves | U3 | Auto |

## B. House Rules and combinations

| ID | Situation | What must happen | Unit | Proof |
|---|---|---|---|---|
| S-018 | +2 on +2 with "same value" stacking | Penalty becomes 4 and moves on | U5 | Auto |
| S-019 | +4 on +2 with "same value" stacking | Rejected | U5 | Auto |
| S-020 | +4 on +2 with "same or higher" stacking | Penalty becomes 6 | U5 | Auto |
| S-021 | +2 on +4 with "same or higher" stacking | Rejected | U5 | Auto |
| S-022 | +2 on +4 with "any draw card" stacking | Penalty becomes 6 | U5 | Auto |
| S-023 | A normal, skip, reverse or flip card is played on a pending penalty | Rejected; only an allowed draw card or taking the penalty is valid | U5 | Auto |
| S-024 | The stack reaches the room's maximum | It stays at the maximum; the next player may still pass it on with a valid card | U5 | Auto |
| S-025 | The penalty is larger than the cards available | Player takes all available cards; the rest is cancelled | U5 | Auto |
| S-026 | The final card is a draw card | The stack or penalty finishes first, then the winner is confirmed | U5 | Auto |
| S-027 | Someone stacks onto another player's final draw card | Allowed; the first player remains the winner | U5 | Auto |
| S-028 | Two players jump in together | The first move received wins; the other card returns | U5 | Auto |
| S-029 | Jump-in arrives just after the next player acts | Rejected because the top card changed | U5 | Auto |
| S-030 | Jump-in during a pending penalty | Allowed only for an identical draw card that the stacking rule accepts | U5 | Auto |
| S-031 | Jump-in uses the player's last card | Player wins under the normal finishing rules | U5 | Auto |
| S-032 | A 7 is the player's last card | Player wins; no swap happens | U5 | Auto |
| S-033 | A 0 is the player's last card | Player wins; hands don't move | U5 | Auto |
| S-034 | A 7 is played with two active players | The two hands swap | U5 | Auto |
| S-035 | A 0 is played after some players have finished | Hands pass only between active players | U5 | Auto |
| S-036 | The chosen swap partner leaves before the swap | Player chooses again; if one player remains, the round ends | U10 | Auto |
| S-037 | A player receives one card through a swap | They get a fresh chance to call "Last card!" | U5 | Auto |
| S-038 | A legal +4 is challenged | Challenger takes the penalty plus 2 | U5 | Auto |
| S-039 | An illegal +4 is challenged | Its player takes 4; any earlier stacked penalty stays with the challenger | U5 | Auto |
| S-040 | A challenge arrives after the next card is stacked | Rejected; the challenge period is over | U5 | Auto |
| S-041 | Several players catch the same missed call | Only the first catch counts | U5 | Auto |
| S-042 | Player calls just before being caught | The first message received by the server decides | U5 | Auto |
| S-043 | A disconnected player missed the call | They can't be caught while disconnected | U10 | Auto |
| S-044 | Several identical cards are played and one remains | "Last card!" applies normally | U5 | Auto |
| S-045 | Several identical draw or skip cards are played together | Each card's effect counts | U5 | Auto |
| S-046 | A penalty takes a player to the knockout limit | They are out, and their cards are shuffled back in | U5 | Auto |
| S-047 | "Draw until playable" reaches the knockout limit | Drawing stops and the player is out | U5 | Auto |
| S-048 | Knockouts leave one player | That player wins immediately | U5 | Auto |
| S-049 | Knockout limit isn't higher than the starting cards | Setting is refused with an explanation | U5 | Auto |
| S-050 | Play to last place: someone finishes | They watch, and turns continue among active players | U5 | Auto |
| S-051 | Two players reach the target score in the same round | Highest score wins; an exact tie is shared | U5 | Auto |
| S-052 | Leader changes rules during a round | Saved for the next round; everyone is told | U14 | Auto |
| S-053 | A surprise rule conflicts with the current rules | It is never offered | U17A | Auto |

## C. Two-Sided and Just Cards

| ID | Situation | What must happen | Unit | Proof |
|---|---|---|---|---|
| S-054 | A flip card is played | Hands, draw pile and discards all change side together | U7 | Auto |
| S-055 | After a flip, the top card is a wild | The player who flipped chooses the colour | U7 | Auto |
| S-056 | After a flip, the top card is an action card | Its action doesn't happen; only its colour and symbol matter | U7 | Auto |
| S-057 | A flip card is the final card | Player wins; the table doesn't flip | U7 | Auto |
| S-058 | "Draw until colour" finds no such colour | Player takes the available cards, then play continues | U7 | Auto |
| S-059 | Someone inspects messages before a flip | Reverse sides aren't present | U9 | Auto |
| S-060 | Reconnect happens during a flip | Player receives the final side only | U9 | Auto |
| S-061 | Just Cards: two players play at the same time | Both count, in the order received | U6 | Auto |
| S-062 | Just Cards: undo a draw | Card is shuffled back into the pile | U6 | Auto |
| S-063 | Just Cards: undo after others have moved | Group is asked; undo is refused if it can't be done safely | U6 | Auto |
| S-064 | Just Cards: a player refuses a swap or gives no answer | Hands stay unchanged and the request expires | U6 | Auto |
| S-065 | Just Cards: a requested card is played before approval | The request is cancelled | U6 | Auto |
| S-066 | Just Cards: too many card types are removed | Decks are added; if no cards remain, Start is blocked | U6 | Auto |
| S-067 | Just Cards: nobody marks the end | The table stays open until the leader ends the round | U6 | Auto |

## D. Joining, leaving and room control

| ID | Situation | What must happen | Unit | Proof |
|---|---|---|---|---|
| S-068 | Two people choose the same name | A small number is added so they can be told apart | U8 | Auto |
| S-069 | Name is empty, very long, emoji-only or right-to-left | Empty is refused; others display safely without breaking the screen | U8 | Auto |
| S-070 | Name contains code | Shown as ordinary text and never run | U8 | Auto |
| S-071 | Player 16 tries to join | Offered a watching place | U8 | Auto |
| S-072 | Two people take the last seat together | One gets it; the other can watch | U8 | Auto |
| S-073 | Someone joins during a round | The table votes: keep playing (average number of cards plus one) or start over. Majority wins; a tie or no answer in 20 seconds keeps playing. The room can also deal them in or make them wait | U8 | Auto |
| S-074 | Someone joins as the leader presses Start | Either included before dealing or placed in the next round, never half-joined | U8 | Auto |
| S-075 | Room code is wrong, expired or typed in lower case | Lower case works; other cases show a clear message | U8 | Auto |
| S-076 | An old QR is scanned | Shows that the room ended and offers Join or Play | U13 | Auto |
| S-077 | A player leaves on their turn | Cards are shuffled back in, any pending choice is settled and the turn moves | U10 | Auto |
| S-078 | A player leaves while a penalty waits for them | Penalty is cancelled and the turn moves | U10 | Auto |
| S-079 | Several players leave together | Each is handled once; round ends if one remains | U10 | Auto |
| S-080 | Everyone disconnects | Game pauses, timers stop and the room stays saved | U10 | Auto |
| S-081 | Leader disconnects for under 60 seconds | They keep control | U10 | Auto |
| S-082 | Leader stays away for 60 seconds | Next connected player becomes leader | U10 | Auto |
| S-083 | Old leader returns | They keep their seat but not automatic control | U10 | Auto |
| S-084 | Leader is knocked out or finishes first | They remain leader while watching | U10 | Auto |
| S-085 | A removed player tries to return | They need leader approval | U9 | Auto |
| S-086 | A player who left returns during the same round | They keep their score, and only get new cards if the table votes for it | U10 | Auto |
| S-087 | Someone other than the leader sends a leader command | Rejected by the server | U8 | Auto |
| S-088 | Rematch starts while someone is missing | They are marked away and can return; Start needs two connected players | U17A | Auto |

## E. Connection and timing

| ID | Situation | What must happen | Unit | Proof |
|---|---|---|---|---|
| S-089 | Player double-taps a card | One move only | U8 | Auto |
| S-090 | Connection drops before a move arrives | Card returns to the hand after rejoining | U15 | Both |
| S-091 | Connection drops after a move is accepted | Rejoining shows the card as played | U9 | Both |
| S-092 | Phone resends an accepted move | It isn't applied again | U8 | Auto |
| S-093 | Updates arrive late or one is missing | Phone requests the full current table | U8 | Auto |
| S-094 | Move and timer finish together | Whichever the server handles first counts; the other is ignored | U10 | Auto |
| S-095 | Phone's clock is wrong | No effect; the server sends remaining time | U10 | Auto |
| S-096 | Phone locks, takes a call or changes app | Player appears away, then returns to the same hand | U17 | Both |
| S-097 | Phone switches between Wi-Fi and mobile data | Online rejoins; Nearby explains how to return to the Wi-Fi | U11 | Device |
| S-098 | Phone warns that Wi-Fi has no internet | Short guide explains how to stay connected | U11 | Device |
| S-099 | Same seat opens in two tabs | Newest tab plays; old tab explains why it stopped | U9 | Auto |
| S-100 | Player refreshes repeatedly | One seat and one live connection remain | U9 | Auto |
| S-101 | Browser data is missing or blocked | Play still works; returning needs leader approval | U9 | Auto |
| S-102 | QR opens in a different or built-in browser | Player can join; an existing seat needs leader approval | U9 | Device |
| S-103 | One phone is very slow | It catches up without delaying anyone else | U15 | Auto |
| S-104 | All 15 players reconnect together | Everyone returns without the server failing | U18 | Auto |

## F. Hosting and saving

| ID | Situation | What must happen | Unit | Proof |
|---|---|---|---|---|
| S-105 | Laptop has several networks or a VPN | Host can choose the right address | U11 | Both |
| S-106 | Laptop's address changes during a game | New QR appears; leader approves returning players | U11 | Both |
| S-107 | Hotspot turns itself off | Game is saved; players return when it is back | U11 | Device |
| S-108 | Hotspot reaches its device limit | Guide suggests a router or another hotspot | U11 | Device |
| S-109 | Wi-Fi blocks devices from reaching each other | "Can't connect?" guide explains and suggests a hotspot | U11 | Device |
| S-110 | Windows Firewall blocks players | Host sees clear steps for private networks | U11 | Device |
| S-111 | Port is already in use | Clear message; Wildpile doesn't start halfway | U1 | Auto |
| S-112 | Wildpile is opened twice on the laptop | Second copy points to the running game | U11 | Auto |
| S-113 | Laptop sleeps | Players see "Host is away" and return after it wakes | U11 | Device |
| S-114 | Server stops during a save | Last complete save is restored | U10 | Auto |
| S-115 | Storage is full or saving fails | Game continues; host sees that recovery is off | U10 | Auto |
| S-116 | Save is damaged or from an older version | It isn't loaded blindly; a clear message offers a new room | U10 | Auto |
| S-117 | Server restarts while a timer or choice is active | Choice returns and its timer starts again | U10 | Auto |
| S-118 | Wi-Fi name or password has special characters | QR still joins the correct network | U11 | Both |

## G. Screens and phones

| ID | Situation | What must happen | Unit | Proof |
|---|---|---|---|---|
| S-119 | Player holds more than 40 cards | Hand scrolls smoothly and every card can be reached | U15 | Both |
| S-120 | 15 players use a small phone | Current player and own hand stay visible | U15 | Both |
| S-121 | Phone rotates while choosing or playing | Choice and hand remain | U15 | Both |
| S-122 | Player presses Back | Asked before leaving; rejoining remains possible | U15 | Both |
| S-123 | Text is enlarged or page is zoomed | Main actions remain usable | U17 | Auto |
| S-124 | Player can't distinguish colours | Shapes and labels show the colour | U12 | Auto |
| S-125 | Player uses a keyboard or screen reader | Turn, hand and actions are announced and usable | U17 | Both |
| S-126 | Reduced motion is on | Movement is removed without hiding information | U17 | Auto |
| S-127 | Phone is silent or doesn't vibrate | A visible turn message remains | U17 | Device |
| S-128 | Battery saver slows animation | Game stays usable and may switch to lighter mode | U17B | Device |
| S-129 | Many effects happen at once | Extra effects are shortened; the real table stays correct | U17A | Auto |
| S-130 | Player sends many reactions | Extra reactions are ignored without interrupting play | U17A | Auto |
| S-131 | A screen crashes | Seat stays safe and one tap reloads it | U15 | Auto |
| S-132 | Browser is too old | Clear message instead of a blank page | U13 | Auto |

## H. Next.js, online and phone hosting

| ID | Situation | What must happen | Unit | Proof |
|---|---|---|---|---|
| S-133 | Player opens a room link directly or refreshes it | Correct room opens in both full and exported versions | U13 | Auto |
| S-134 | Player moves between Next.js screens | The same live connection continues | U13 | Auto |
| S-135 | Page first appears before saved name or theme loads | No flicker, mismatch error or wrong seat | U13 | Auto |
| S-136 | App updates while a page is open | Page refreshes at a safe moment and rejoins | U15 | Auto |
| S-137 | Internet is unavailable from the start of a Nearby game | Fonts, icons, sounds and pages all load from the host | U18 | Both |
| S-138 | Host starts without a finished build | Clear instruction appears; development mode isn't used silently | U1 | Auto |
| S-139 | Someone guesses room codes or floods the server | Requests are slowed or blocked; other rooms continue | U20 | Auto |
| S-140 | Another website tries to connect to a room | Connection is refused | U20 | Auto |
| S-141 | One online room fails | Other rooms continue | U20 | Auto |
| S-142 | Online server updates during games | Games are saved and players return automatically | U21 | Both |
| S-143 | Server reaches its room or memory limit | New rooms are refused politely; current games continue | U20 | Auto |
| S-144 | Phone host gets a call, changes app or locks | Hosting continues or pauses safely, then recovers | U22 | Device |
| S-145 | Phone stops Wildpile to save battery | Last saved game can be reopened by the host | U23 | Device |
| S-146 | Host phone's battery runs out | Game resumes from the last save on that phone | U23 | Device |

---

## Group sizes and settings to test together

Automated games mix these values rather than testing each one alone.

| Setting | Values |
|---|---|
| Players | 2, 3, 5, 10, 14 and 15 |
| Starting cards | 1, 2, 7, 11, 24 and 25 |
| Style | Classic, Two-Sided, Brutal and Just Cards |
| Stacking | All four choices |
| Drawing | One card and until playable |
| Ending | First out, last place and points |
| Extra rules | None, each alone, every pair, and all compatible rules together |
| Connection | Normal, slow, repeated messages and random disconnects |

## How gaps are handled

1. When a new situation appears, add a row with the correct result before fixing it.
2. If the correct result depends on taste, ask the group or make it a House Rule.
3. Add a test that fails first, fix the cause, then run the full list again.
4. Never remove or weaken a row just to make tests pass.

## Added after the first online test

| ID | Situation | What must happen | Test |
|---|---|---|---|
| S-150 | A round starts | Three-second countdown, then one card each in turn; nobody can play and no timer runs until the last card lands | `midgame.test.js`, `opening.spec.js` |
| S-151 | Someone refreshes during the deal | They join it where it is | `opening.spec.js` |
| S-152 | A player neither plays nor draws in time | Two extra cards on top of any penalty, and the turn passes | `timing.test.js` |
| S-153 | The player whose turn it is loses connection | The table waits 15 seconds (30 with the timer off), then they draw one card with no extra penalty | `midgame.test.js` |
| S-154 | They return during their turn | At least 10 seconds to look, once per turn, so dropping out repeatedly can't stall the game | `midgame.test.js` |
| S-155 | Someone leaves and rejoins to swap a bad hand | The table has to vote, even when newcomers are normally dealt in | `midgame.test.js` |
| S-156 | A card is pressed and held | It explains itself and isn't played | `midgame.spec.js` |
| S-157 | Nothing fits | After 17 seconds a card is drawn, with no fine; if it fits, they may still play it | `timing.test.js`, `midgame.test.js` |
| S-158 | Someone else is stuck | Their shorter timer is never shown to others, because it would give their hand away | `midgame.test.js` |
| S-159 | Two or three players | They start with 4 or 2 extra cards; with a knockout limit that goes up instead. Hands below 5 cards are left alone | `timing.test.js` |
| S-160 | A round reaches 15 minutes | Final lap: two more turns each, then the smallest hand wins. The clock stops while everyone is away | `timing.test.js`, `midgame.test.js` |
| S-161 | A card is played or drawn | It hovers for half a beat before it lands; sound, big moment and next turn wait for it | `movement.spec.js` |
| S-162 | Someone's time runs out five turns in a row | They are out for this round, their cards go back into the pile and the others play on; with two players the other one wins. They are back in the next round | `timing.test.js`, `midgame.test.js`, `rules.spec.js` |
| S-163 | They make a move after two or four misses | The count starts again from zero. A card drawn because nothing fits, or the leader's skip, neither counts nor resets | `timing.test.js` |
| S-164 | Another move follows an action card quickly | The stamp stays readable for a full second before the next one replaces it | `moments.spec.js` |
| S-165 | Fifteen phones on one Wi-Fi join online, or all reconnect at once | Everyone gets in; only wrong codes use up the strict limit | `rooms.test.js` |
| S-166 | One address opens endless connections or floods pages | It gets a 429 answer; everyone else carries on | `rooms.test.js`, `start.test.js` |
| S-167 | A page, a disconnect or a saved table fails unexpectedly | It is logged, and the other tables keep running | `rooms.test.js`, `start.test.js`, `recovery.test.js` |
