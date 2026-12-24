-- Everything the leaderboard knows. A player is a name, a country and a hashed key: no address, no e-mail, no device.
CREATE TABLE players (
  id TEXT PRIMARY KEY, hash TEXT NOT NULL, name TEXT NOT NULL, fold TEXT NOT NULL UNIQUE, cc TEXT,
  made INTEGER NOT NULL, seen INTEGER NOT NULL, refused INTEGER NOT NULL DEFAULT 0
) WITHOUT ROWID;
-- One row per character. The first six columns are what counts on the board, all gained since the player joined;
-- the l-columns are the totals the game reported last, so only what is new is added.
CREATE TABLE chars (
  pid TEXT NOT NULL, cid TEXT NOT NULL, kind TEXT NOT NULL,
  xp INTEGER NOT NULL DEFAULT 0, act INTEGER NOT NULL DEFAULT 0, vic INTEGER NOT NULL DEFAULT 0, mis INTEGER NOT NULL DEFAULT 0, bad INTEGER NOT NULL DEFAULT 0, spe INTEGER NOT NULL DEFAULT 0,
  lxp INTEGER NOT NULL, lact INTEGER NOT NULL, lvic INTEGER NOT NULL, lmis INTEGER NOT NULL, lbad INTEGER NOT NULL, lspe INTEGER NOT NULL,
  at INTEGER NOT NULL, PRIMARY KEY (pid, cid)
) WITHOUT ROWID;
-- The same six, week by week (weeks start on Monday, 00:00 UTC).
CREATE TABLE weeks (
  week INTEGER NOT NULL, pid TEXT NOT NULL, cid TEXT NOT NULL, kind TEXT NOT NULL,
  xp INTEGER NOT NULL DEFAULT 0, act INTEGER NOT NULL DEFAULT 0, vic INTEGER NOT NULL DEFAULT 0, mis INTEGER NOT NULL DEFAULT 0, bad INTEGER NOT NULL DEFAULT 0, spe INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (week, pid, cid)
) WITHOUT ROWID;
-- The best try of each player in each daily challenge.
CREATE TABLE daily (
  day INTEGER NOT NULL, kind TEXT NOT NULL, pid TEXT NOT NULL, score INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 1, at INTEGER NOT NULL,
  PRIMARY KEY (day, kind, pid)
) WITHOUT ROWID;
-- A key made here, on the server, that signs the start of a daily challenge. It never leaves the database.
CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID;
INSERT INTO meta (k, v) VALUES ('sign', lower(hex(randomblob(32))));
