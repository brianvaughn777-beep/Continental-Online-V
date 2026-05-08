# Continental — Online

An online multiplayer version of the Spanish 7-hand card game **Continental**. American-style cards, classic green felt table, room codes so you can play with your friends across the internet.

## Game rules (quick)

7 progressive hands. Each hand has a contract you must build before going down:

| Hand | Cards dealt | Contract |
|------|-------------|----------|
| 1 | 6  | 2 trios |
| 2 | 7  | 1 trio + 1 run |
| 3 | 8  | 2 runs |
| 4 | 9  | 3 trios |
| 5 | 10 | 2 trios + 1 run |
| 6 | 11 | 1 trio + 2 runs |
| 7 | 12 | 3 runs |

- **Trio** = 3 cards of the same rank (any suit)
- **Run** = 4+ consecutive cards of the same suit
- **Jokers** are wild
- Aces can be low (A-2-3-4) or high (10-J-Q-K-A) but cannot wrap around

On your turn: draw 1 (deck or top of discard) → optionally go down → optionally lay off cards on existing melds → discard 1 to end the turn. The hand ends when someone empties their hand. Everyone else's leftover cards count against them: 2-9 = 5, 10/J/Q/K = 10, Ace = 20, Joker = 50. Lowest total after 7 hands wins.

2-6 players. Uses 2 decks (108 cards w/ jokers), or 3 decks for 5-6 players.

## Local play (same wifi)

1. Install [Node.js 18+](https://nodejs.org/) on the computer that will host.
2. In a terminal, from this folder:
   ```
   npm install
   npm start
   ```
3. The server prints `Continental server listening on http://localhost:3000`.
4. On the same computer, open `http://localhost:3000` and click **Create new game**. Note the 4-letter room code.
5. Friends on the same wifi can open `http://<your-local-ip>:3000` (find your IP with `ipconfig` on Windows or `ifconfig` / `ip a` on Mac/Linux), type the room code, and join.

## Online play (friends anywhere)

You need to host the server somewhere your friends can reach. Easiest free options:

### Option A — ngrok (zero-config tunnel)

Run the server locally, then expose it with ngrok:

```
npm start          # in one terminal
ngrok http 3000    # in another terminal
```

ngrok prints an HTTPS URL like `https://abcd-1-2-3-4.ngrok-free.app`. Send that to your friends. They type the room code on your screen and join.

### Option B — Render.com (free, always-on)

1. Push this folder to a GitHub repo.
2. Go to https://render.com → New → Web Service → connect the repo.
3. Build command: `npm install`. Start command: `npm start`. Render auto-detects `PORT`.
4. Render gives you a URL like `https://continental-online.onrender.com`. Share it.

### Option C — Railway / Fly.io / Glitch / Replit

Any Node-friendly host works. The server reads `process.env.PORT`.

## Project layout

```
continental/
├── server.js          # Express + Socket.io server
├── game.js            # Pure Continental game logic
├── test-game.js       # Logic tests (run with: node test-game.js)
├── public/
│   ├── index.html     # UI
│   ├── style.css      # Green-felt theme
│   ├── cards.js       # Card rendering
│   └── client.js      # Socket + UI behavior
└── package.json
```

## How a player goes down

1. On your turn, click the deck or the top of the discard to draw.
2. Click **Go down (lay melds)**.
3. Select cards in your hand, then click **Add selected as Trio** or **Add selected as Run**. Repeat until your contract is satisfied.
4. Click **Confirm Go Down**.
5. After going down, click any card in your hand and click **Lay off on meld** to attach it to an existing meld (yours or anyone else's).
6. End your turn by selecting one card and clicking **Discard selected**.

If your discard empties your hand, you go out and the hand ends.

## Notes & limitations

- This implementation does not include the optional "out-of-turn discard pickup with penalty card" rule from some variants. It can be added later if your group plays with it.
- Disconnected players hold their seat. If they reconnect with the same name, they rejoin.
- The host (whoever created the room) is the only person who can start the game and advance to the next hand. If the host disconnects, the next person becomes host (in lobby only).

Have fun!
