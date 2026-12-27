// Saved games. Everything stays in this browser.
const KEY = 'vibe-cricket-saves', LIVE = 'vibe-cricket-live', BEST = 'vibe-cricket-best', NETS = 'vibe-cricket-nets', SOLO = 'vibe-cricket-solo';
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

const saved = read(KEY);
export const db = {
  tournaments: Array.isArray(saved?.tournaments) ? saved.tournaments : [],
  careers: Array.isArray(saved?.careers) ? saved.careers : [],
  /** The match in progress: { ctx, match }. */
  live: read(LIVE),
  /** False when the browser refused the last save (private window, or full). */
  ok: true,
  save() { this.ok = write(KEY, { tournaments: this.tournaments, careers: this.careers }); },
  setLive(v) { this.live = v; if (!write(LIVE, v)) this.ok = false; },
  get best() { return +read(BEST) || 0; },
  set best(v) { write(BEST, v); },
  /** How you last had the training nets set up. */
  get nets() { return read(NETS) || {}; },
  set nets(v) { write(NETS, v); },
  /** Your name, spot and format from the last one-off match. */
  get solo() { return read(SOLO) || {}; },
  set solo(v) { write(SOLO, v); },
  tournament(id) { return this.tournaments.find((t) => t.id === id); },
  career(id) { return this.careers.find((c) => c.id === id); },
  careerTournaments(id) { return this.tournaments.filter((t) => t.career?.id === id); },
};
