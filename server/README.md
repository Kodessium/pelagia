# The leaderboard server

A Cloudflare Worker with a D1 database, both on the free plan: <https://pelagia-board.kodessium.workers.dev>. The game works without it; only the leaderboard page and the ranking of the daily challenge need it.

## What it knows

| Table | What is in it |
|---|---|
| `players` | an id, a name, a country code, a SHA-256 fingerprint of the player's secret key, when they joined and were last seen, how many reports were refused |
| `chars` | six totals per character since joining: experience, active time, victims, missions, badges, species |
| `weeks` | the same six, per week (Monday, 00:00 UTC) |
| `daily` | the best try of each player in each daily challenge |

No e-mail, no device, no address. The country comes from Cloudflare (`request.cf.country`). The address of a visitor is used by the rate limits and is not written down. Leaving the leaderboard deletes every row of that player.

Weeks older than four weeks and challenges older than a month are swept every night.

## What it refuses

The game runs on the player's own computer, so nothing it says is taken for granted (`src/rules.js`):

- more play than the time that passed since the last report, or since the player joined;
- more experience, victims, missions, badges or species than a very good player could reach in that time;
- a daily score that comes in before the run can be over (the server signs the start of each run), or that is higher than the challenge allows;
- requests that do not come from the game's own page, more than 5 new players or 90 requests a minute from one place, and offensive names (`src/words.js`).

A determined cheater can still send believable numbers. Nobody can send absurd ones.

## Commands

Run these in the project folder. The first time on a new computer, in this folder (`server`): `npm install`, `npm run migrate` for the local database, and `npx wrangler login` before you put anything online.

| Command | What it does |
|---|---|
| `npm run board:test` | tests the server with honest and dishonest players |
| `npm run board` | runs it on this computer, at port 8787, with a database of its own; `npm run dev` uses that one |
| `npm run board:deploy` | puts a new version online |

## Keeping it tidy

In this folder (`server`), look for a player:

```powershell
npx.cmd wrangler d1 execute DB --remote --command "SELECT id, name, cc, refused FROM players WHERE name LIKE '%name%'"
```

Remove one, with everything they did (put the id from above in all four places):

```powershell
npx.cmd wrangler d1 execute DB --remote --command "DELETE FROM chars WHERE pid = 'ID'; DELETE FROM weeks WHERE pid = 'ID'; DELETE FROM daily WHERE pid = 'ID'; DELETE FROM players WHERE id = 'ID'"
```

## Free plan

100,000 requests a day, and in D1 5 million rows read and 100,000 rows written a day. When a limit is reached the leaderboard answers with an error until 00:00 UTC, and the game says that it cannot be reached. Progress is not lost: the next report carries it.
