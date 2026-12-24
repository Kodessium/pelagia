// The player's side of the leaderboard: who they are there, what is sent and when. Nothing is sent before the player joins, and nothing is asked for before they open the page.
const AT = import.meta.env.VITE_BOARD || (import.meta.env.DEV ? 'http://localhost:8787' : 'https://pelagia-board.kodessium.workers.dev'), KEY = 'pelagia.board', GAP = 16e3, OFTEN = 3e5;
const count = o => Object.keys(o).length;
const WHY = { taken: 'Someone already has this name. Try another one.', name: 'A name needs 2 to 18 letters or digits.', rude: 'This name will not do. Try another one.', many: 'Too many tries at once. Wait a minute.', who: 'Your place on the leaderboard is gone. You can join again.' };
/** Reasons in words. away: the server could not be reached at all. */
export class Trouble extends Error { constructor(why) { super(WHY[why] ?? 'The leaderboard cannot be reached right now.'); this.why = why; this.away = !WHY[why]; } }
export class Board {
  constructor(game) {
    this.g = game; this.me = null; this.sent = 0; this.key = ''; this.got = new Map(); this.skew = 0; try { const m = JSON.parse(localStorage.getItem(KEY)); if (typeof m?.id === 'string' && typeof m.key === 'string') this.me = m; } catch { /* not joined, or storage blocked */ }
    setInterval(() => { if (game.mode === 'play' && Date.now() - this.sent > OFTEN) this.sync(); }, 3e4); addEventListener('pagehide', () => this.sync(true));
  }
  #keep() { try { if (this.me) localStorage.setItem(KEY, JSON.stringify(this.me)); else localStorage.removeItem(KEY); } catch { /* it lasts for this visit */ } }
  /** A finished run that could not be handed in yet. It waits next to the key, so closing the page does not lose it. */
  get pend() { return this.me?.pend ?? null; }
  set pend(t) { if (!this.me) return; if (t) this.me.pend = t; else delete this.me.pend; this.#keep(); }
  /** The server's clock, as far as it is known: the challenge changes at the same moment for everyone. */
  get now() { return Date.now() + this.skew; }
  async #ask(way, body, last) {
    let r, o; try { r = await fetch(`${AT}/${way}`, body ? { method: 'POST', body: JSON.stringify(body), keepalive: !!last, credentials: 'omit', signal: last ? undefined : AbortSignal.timeout(12e3) } : { credentials: 'omit', signal: AbortSignal.timeout(12e3) }); o = await r.json(); } catch { throw new Trouble(); }
    if (r.ok) return o; if (o.why === 'who' && this.me && body?.id === this.me.id) { this.me = null; this.#keep(); } throw new Trouble(o.why);
  }
  /** One character in numbers. fresh: born here after joining, so all it has done counts. */
  #line(c) { const s = c.stats; return { cid: c.cid, kind: c.kind, fresh: !!c.born && !!this.me && c.made >= this.me.at, xp: Math.floor(c.xp), act: Math.floor(c.act), vic: Math.floor(s.kills), mis: Math.floor(c.done), bad: count(c.got), spe: count(c.seen) }; }
  get #chars() { return this.g.save.chars.filter(Boolean).map(c => this.#line(c)); }
  async join(name) { const S = this.g.save; S.keep(); const o = await this.#ask('join', { name, chars: this.#chars }); this.me = { id: o.id, key: o.key, name: o.name, cc: o.cc, at: Date.now() }; this.#keep(); S.rename(o.name); this.me.tried = S.name; this.sent = Date.now(); this.key = ''; this.got.clear(); return this.me; }
  async leave() { const { id, key } = this.me; await this.#ask('leave', { id, key }); this.me = null; this.pend = null; this.#keep(); this.got.clear(); }
  /** Sends what is new since the last time. Never disturbs the game: what cannot be sent now is sent later. */
  async sync(last = false) {
    const m = this.me, S = this.g.save; if (!m || this.at) return; const chars = this.#chars, key = JSON.stringify([S.name, chars]); if (key === this.key && !this.pend) return; clearTimeout(this.later); const wait = GAP - (Date.now() - this.sent); if (wait > 0) { if (!last) this.later = setTimeout(() => this.sync(), wait + 200); return; }
    this.sent = Date.now(); this.at = 1; try { S.keep(); const o = await this.#ask('sync', { id: m.id, key: m.key, name: S.name === m.tried ? undefined : S.name, chars }, last); m.tried = S.name; m.name = o.name; m.cc = o.cc; m.note = o.note ?? (S.name === o.name ? null : m.note); if (!o.busy) this.key = key; this.#keep(); if (this.pend) await this.finish(this.pend); } catch { /* offline: the next report carries everything */ } finally { this.at = 0; }
  }
  // ---- the daily challenge ----
  /** A ticket for one run: the server notes when it began. Without a connection the run still counts on this computer. */
  async start(c) { const m = this.me; if (!m) return null; try { const o = await this.#ask('start', { id: m.id, key: m.key, kind: c.kind }); this.skew = o.at - Date.now(); return o.day === c.day ? { day: o.day, kind: c.kind, at: o.at, sig: o.sig } : null; } catch { return null; } }
  async finish(t) { const m = this.me; if (!m || !t?.sig) return null; try { const o = await this.#ask('finish', { id: m.id, key: m.key, ...t }); this.pend = null; for (const k of this.got.keys()) if (k.startsWith('daily')) this.got.delete(k); return o; } catch (e) { this.pend = e.away && this.now - t.at < 35e5 && !(this.pend?.score > t.score) ? t : null; return e.away ? { later: true } : { no: true }; } }
  // ---- reading ----
  async #read(way) { const o = this.got.get(way); if (o && Date.now() - o.t < 2e4) return o.v; const v = await this.#ask(way); if (this.got.size > 60) this.got.clear(); this.got.set(way, { t: Date.now(), v }); return v; }
  #query(o) { return new URLSearchParams(Object.entries({ ...o, me: this.me?.id }).filter(([, v]) => v !== undefined && v !== null && v !== '')); }
  top(by, { span, kind, cc } = {}) { return this.#read(`board?${this.#query({ by, span, kind, cc })}`); }
  countries(span) { return this.#read(`countries?span=${span}`); }
  daily(kind, { day, cc } = {}) { return this.#read(`daily?${this.#query({ kind, day, cc })}`); }
}
