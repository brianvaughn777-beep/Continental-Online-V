# Continental — Online (v2)

An online multiplayer version of the Spanish 7-hand card game **Continental**, with American-style cards, classic green felt table, and room codes so you can play with your friends across the internet.

## Rules (per official Fournier reglamento)

7 progressive hands. Each hand has a contract you must build before going down:

| Hand | Code | Cards dealt | Contract |
|------|------|-------------|----------|
| 1 | TT  |  7 | 2 trios |
| 2 | TE  |  8 | 1 trio + 1 run |
| 3 | EE  |  9 | 2 runs |
| 4 | TTT | 10 | 3 trios |
| 5 | TET | 11 | 2 trios + 1 run |
| 6 | ETE | 12 | 1 trio + 2 runs |
| 7 | EEE | 13 | 3 runs |

- **Trio** = 3+ cards of the same rank (any suit)
- **Run**  = 4+ consecutive cards of the same suit
- **Jokers** are wild. A run cannot have two jokers in a row.
- **Aces** can be low (A-2-3-4) or high (10-J-Q-K-A) but cannot wrap (no K-A-2).
- **Decks**: ceil(numPlayers / 2). 3 jokers per deck.
- **Bonus**: if you go down + close in the same turn, you get **-10 points**.
- **Robar de contra**: when someone discards, other players (in turn order) can take that card out of turn within a configurable timer (default 5s); they receive a penalty card from the deck.
- **Joker swap**: a player who has gone down can swap a real card from their hand for a joker that's in any laid run, provided the rank matches the joker's slot.

Scoring leftovers when someone goes out: 2-9 = 5, 10/J/Q/K = 10, Ace = 20, Joker = 50. Lowest total after 7 hands wins.

2-6 players. American-style 52-card deck + 3 jokers per deck.

## Local play (same wifi)

1. Install [Node.js 18+](https://nodejs.org/) on the host computer.
2. From this folder:
   ```
   npm install
   npm start
   ```
3. The server prints `Continental server listening on http://localhost:3000`.
4. Open `http://localhost:3000` and click **Crear nueva partida** / **Create new game**.
5. Friends on the same wifi can open `http://<your-local-ip>:3000`, type the 4-letter room code, and join.

## Online play (friends anywhere)

### Option A — ngrok (zero-config tunnel)

```
npm start
ngrok http 3000
```

ngrok prints an HTTPS URL — share it.

### Option B — Render.com (free, always-on-ish)

1. Push this folder to a GitHub repo.
2. Go to https://render.com → New → Web Service → connect the repo.
3. Build command: `npm install`. Start command: `npm start`. Render auto-detects `PORT`.
4. Render gives you a URL like `https://your-app.onrender.com`. Share it.

Note: free Render web services sleep after 15 min of inactivity. The first request after sleep takes 30-60s to wake up.

### Option C — Railway / Fly.io / Glitch / Replit

Any Node-friendly host works. The server reads `process.env.PORT`.

## Updating an already-deployed Render site

When you change the code locally:

1. Commit your changes:
   ```
   git add .
   git commit -m "describe what changed"
   git push
   ```
2. Render detects the push to your `main` branch and **automatically redeploys**. Watch the "Logs" / "Events" tab on Render — you'll see "Deploying" → "Live" in 1-3 minutes.
3. The same URL stays the same. Tell your friends to refresh their browser tab.

## Settings (host only, in lobby)

- **Hints** — show whether your hand can lay down right now.
- **Robar de contra** — enable/disable, plus 2-20 second timer.
- **Language** — Spanish or English UI.
- **Hand rows** — per player: 1 row (compact) or 3 rows (drag cards between rows).

## Project layout

```
continental/
├── server.js            # Express + Socket.io server
├── game.js              # Pure Continental game logic
├── test-game.js         # Logic tests (run with: node test-game.js)
├── public/
│   ├── index.html       # UI shell
│   ├── style.css        # Green-felt theme
│   ├── i18n.js          # EN/ES translations
│   ├── cards.js         # Card rendering + Web Audio sound effects
│   └── client.js        # Socket + UI behavior, drag&drop, contra, hints
└── package.json
```

## Notes & limitations

- Disconnected players hold their seat; if they reconnect with the same name they rejoin (only mid-game; in lobby they need to rejoin manually).
- The host (room creator) starts the game and advances between hands.
- Sounds are generated via Web Audio API — no audio files needed.
- All UI strings live in `public/i18n.js` if you want to tweak wording.

Have fun!
