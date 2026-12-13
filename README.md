# Signal Party: the team quiz board race for events

A board race for college fests and quiz events, played on phones. Teams of about three share **one phone per team** and answer tech questions together. **Every correct answer moves the team one space** towards the finish. There are no dice. The board is shown on a projector, and one laptop runs everything.

- **Phones over local wifi**: the laptop runs a small server, and team phones join by scanning a QR code on the same wifi or the laptop's hotspot. Scores reach the host screen by themselves, and the host confirms them before anyone moves. No internet, no login and no app to install.
- **10 balanced maps**: 2 to 5 paths, ring-shaped boards, and short, standard and long games (3 to 7 rounds). Every map was simulated so that no route is a free win.
- **Department themes**: one click renames the board for your event. The rules stay the same. Examples:
  - ECE: *Transmitter → Receiver, Noise, ISI, Frequency Hop*
  - CSE: *Hello World → Production, Bug, Merge Conflict*
  - Also Mechanical, Civil, EEE, Biotech, Aerospace, AI/Data and General.
  - You can also type your own wording.
- **Made for the event hall**: a projector window mirrors the board live, with a big timer, card reveals, a leaderboard and the join QR code. Host controls stay on the laptop.
- **Up to 10 teams**, any number of winners, and a fallback ranking so the game always ends with a result.

> Signal Party merges two earlier projects: **FestRun** (formerly *CIPHERON — Signal Run*, the host-run board race) and **LAN Quiz**, which let teams answer on their phones.

---

## Play it

You need [Node.js](https://nodejs.org) 20.19 or newer on the event laptop.

```bash
npm install
npm run event        # builds the game, then starts the server on port 8080
```

The server prints two kinds of address:

- **Host screen**: open `http://localhost:8080/` on the laptop.
- **Team phones**: `http://<laptop-address>:8080/join`. The host screen also shows this as a QR code.

Phones must be on the **same wifi or hotspot** as the laptop. If the laptop has more than one network (wifi plus its own hotspot, for example), pick the one the phones use under **Phones join through** in the Lobby. If phones can't connect, allow Node.js through the laptop's firewall for private networks.

Before an event, run `npm run fresh` once to clear any test game the server saved. The server keeps its state in `server/data/`, so a restart or a refreshed browser resumes where you were.

### Without phones

Open the built game without the server (the GitHub Pages link, or `python3 serve.py` after `npm run build`) and it runs in host-only mode: you read questions out, and the host types each team's correct count after every round. Everything else works the same.

---

## Running an event

### Lobby
1. **Teams**: set the number of teams (1–10), rounds (3–8) and winners, and type the team names. The Lobby tells you how many rounds the chosen map is tuned for.
2. **Phones**: each team scans the QR code and taps its name. The Lobby shows how many teams have joined.
3. **Your event**: type the event name (e.g. *TECHNOVA 2026*) and pick the **department theme**. Use *Change the wording…* to rename anything yourself.
4. **Choose a map**: filter by *Quick / Standard / Long* and press **USE MAP**. This also sets the map's recommended rounds and winners.
5. Click **Open projector ↗**, drag that window onto the projector and press **F** for fullscreen.
6. **Start the game**.

The host screen has five tabs: **Lobby**, **Game**, **Teams** (rename, withdraw, release a lost phone), **Questions** (edit the question bank) and **Results** (podium, round-by-round scores, CSV download).

### Picking a map

| Map | Paths | Rounds | Best for |
|---|---|---|---|
| **Quick Sprint** | 2 short paths | 3 | prelims, tight slots, 2–8 teams |
| **Lightning Triple** | 3 (12 / 13 / 15) | 4 | a shorter 4-round game |
| **Triple Route** | 3 (15 / 16 / 19) | 5 | the original, most-tested board |
| **S-Curve** | 2 (15 / 17) | 5 | small groups, easy to read |
| **Crossroads** | 4 (14–18) | 5 | 6–10 teams, less crowding |
| **Five-Lane Highway** | 5 (14–19) | 5 | a big field of teams |
| **Wheel** | 2 rings | 5 | lots of lead changes |
| **Chain Links** | 3 small rings | 5 | a decision every few spaces |
| **Grand Spiral** | 3 rings | 6 | a finals slot |
| **Marathon** | 3 (20 / 22 / 25) | 7 | a grand finale |

Rule of thumb: an average team gets about 3 answers right per round, so the shortest route should be about **3 × rounds**.

### How a round works
1. **Answer (30 s)**: every team answers the same 6 questions at once on its phone. Multiple-choice and typed answers are both marked by the server.
2. **Scores**: each phone's score fills in on the host screen. The host can correct any of them, then confirms. Nothing moves before that.
3. **Movement**: teams move one at a time, in an order that rotates by two seats each round. On their turn, a team either **moves** its correct-answer count or **uses a card** instead (it gives up that round's movement).
   - At a fork, the team chooses a path. Click the glowing space or a route card.
   - Landing on a special space triggers it:
     - **Mystery** (*Chance*): the team gets a quick question on its phone. If they get it right, they win a card.
     - **Trap** (*Noise*): a quick question on the phone. If they get it wrong, they slip back.
     - **Boost**: the team jumps forward.
4. Reaching the finish locks the team into the next winner slot. After the last round, a **fallback ranking** fills any empty slots: fewest spaces to go, then most correct answers in the final round, then a sudden-death question.

**Cards.** A team holds at most one copy of each card. Each is single use, and a card can't be played in the turn it was won.

| Card (General / ECE name) | What it does |
|---|---|
| Push Back / *ISI* | A team within 3 spaces moves back 2 |
| Swap / *Frequency Hop* | Swap positions with any active team |
| Shield / *Orthogonality* | Block one card played against you |

**Host safety net:**
- **Undo** (in the ⚙ settings menu) reverts any game action.
- **Event controls**: give a card, place a team on any space, withdraw a team, turn timer beeps and auto-timers on or off, and download the event log as CSV.
- **Pause** stops the timer; **End game** asks first.

The **Map Editor** is locked while a game is running. The hidden **Board Balancer** (Ctrl + Shift + B) simulates any map.

### Questions

The question bank is [`server/questions.json`](server/questions.json): a list of rounds of 6 questions, plus a pool of quick questions for the special spaces. Edit it in the **Questions** tab or by hand. The sample bank has only 2 rounds; when a game has more rounds than the bank, the rounds repeat from the start, so add your own before the event. Answers never reach the projector.

---

## Make it yours

- **Themes and wording**: edit [`src/core/terms.ts`](src/core/terms.ts) to add a department pack, or use *Change the wording…* in the Lobby with no code at all.
- **Maps**: use the in-app **Map Editor** (drag spaces, add or move specials, rename paths, save and export JSON), or add a preset in [`src/data/mapPresets.ts`](src/data/mapPresets.ts) and check it with `npm run maps`.
- **Look**: four map styles under **⚙ → Map style**: Clean Cartoon (the default), Galactic, Hybrid and Neon.
- **Server**: port, team ids and timers are in [`server/config.json`](server/config.json). `PORT=9000 npm start` overrides the port.

[CONTRIBUTING.md](CONTRIBUTING.md) walks through adding a map or a theme.

---

## How the balancing works

The same rules engine ([`src/core/engine.ts`](src/core/engine.ts)) runs the live game and a Monte-Carlo simulator ([`src/sim/`](src/sim)).

**What each simulated game models:**
- a realistic spread of team skill (mean ≈ 3.3 correct answers out of 6);
- route choices, quick questions and card play;
- the fallback ranking.

**What `npm run maps` reports for every shipped map** (20,000 games by default):
- **Route fairness**: the qualify rate for teams that pick a route at random. The gap between the best and worst route is at most about 4 points on every shipped map.
- **Pace**: how many games end by teams actually reaching the finish rather than by fallback. This is 72–96 % at each map's recommended round count.
- **Rule checks**: placement rules (no adjacent specials, no Boost within 4 spaces of the finish, …) and overlapping spaces.

Longer routes carry Boosts and shorter ones carry Traps, so that on average the routes cost the same. For the original Triple Route, [`reports/balance-report.md`](reports/balance-report.md) has the full 250,000-game study, and `npm run optimize` reruns it.

The answer model is an assumption. If your teams are much stronger or weaker, open the Board Balancer, enter your own answer distribution, and re-check the map.

---

## Development

```bash
npm run dev        # dev server with hot reload (run `npm run server` beside it for phones)
npm test           # rules, state machine, maps, themes (node:test) + the server's checks
npm run typecheck
npm run maps       # simulate + check every map preset
npm run build      # production build into dist/
npm start          # the server, serving the last build
```

```
src/core/     rules engine (no randomness), board graph, map layout, wording packs
src/data/     map presets, the optimizer's tuned board
src/sim/      Monte-Carlo simulator, metrics, optimizer, Web Worker
src/state/    host game state machine (undo, log, persistence, projector sync)
src/net/      the host's link to the server, QR code encoder
src/phone/    the team phone page
src/ui/       host screens (lobby, game, teams, questions, results), projector, map editor, balancer
src/ui/board/ SVG board: camera, themes, tiles, pawns, landmarks, effects
server/       the event server (Node built-ins only), question bank, config, its checks
scripts/      map checker and optimizer command-line tools
tests/        node:test suites
```

## Publishing your own copy

1. Create a GitHub repository and push this folder to its `main` branch.
2. In the repository, go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
3. The workflow in `.github/workflows/deploy.yml` tests, builds and publishes the game on every push. Your link will be `https://<your-user>.github.io/<repo>/`. GitHub Pages has no server, so that copy runs in host-only mode; phones need `npm run event` on a laptop.

## License

[MIT](LICENSE). Use it at your fest, fork it, and change it.
