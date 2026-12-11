/**
 * @typedef {"kobo" | "koreader"} Source
 * @typedef {{
 *   key: string,
 *   title: string,
 *   author: string,
 *   pages: number,
 *   source: Source,
 *   started: number | null,
 *   finished: number | null,
 *   lastRead: number | null,
 *   seconds: number,
 * }} Book
 * @typedef {{ book: string, start: number, seconds: number, page: number }} Reading
 * @typedef {{ book: string, created: number }} Highlight
 * @typedef {{ books: Book[], readings: Reading[], highlights: Highlight[], sources: Source[] }} Library
 *
 * Times are epoch milliseconds. `seconds` on a book is its total reading time; dated time
 * lives in `readings`, one per page view (KOReader only: Kobo keeps no per-day history).
 */

/** @typedef {import("sql.js").Database} Database */

/**
 * @param {Database} db @param {string} sql
 * @returns {Record<string, unknown>[]}
 */
export function rows(db, sql) {
  const [result] = db.exec(sql);
  if (!result) return [];
  return result.values.map((values) => Object.fromEntries(result.columns.map((column, i) => [column, values[i]])));
}

/** @param {Database} db @param {string} table */
export function columnsOf(db, table) {
  return new Set(rows(db, `PRAGMA table_info(${table})`).map((row) => String(row.name)));
}

/** @param {unknown} value */
export function text(value) {
  return value === null || value === undefined ? "" : String(value).trim();
}

/** @param {unknown} value */
export function count(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

/**
 * Same book read in both apps, or listed twice: the first copy wins and keeps the earliest
 * start and finish seen. Keys are only unique inside one file (two KOReader devices both have a
 * book with id 1), so each library gets its own rename table and a clashing key gets a suffix.
 * The exact same page view found in two files (stats synced between devices) counts once.
 * @param {Library[]} libraries
 * @returns {Library}
 */
export function merge(libraries) {
  /** @type {Map<string, Book>} */
  const byTitle = new Map();
  /** @type {Map<string, string>[]} */
  const renames = libraries.map(() => new Map());
  /** @type {Set<string>} */
  const usedKeys = new Set();
  /** @param {number | null} a @param {number | null} b */
  const earliest = (a, b) => (a === null ? b : b === null ? a : Math.min(a, b));
  libraries.forEach((library, index) => {
    for (const book of library.books) {
      const id = `${book.title.toLowerCase()}|${book.author.toLowerCase()}`;
      const kept = byTitle.get(id);
      if (!kept) {
        let key = book.key;
        for (let n = 2; usedKeys.has(key); n++) key = `${book.key}~${n}`;
        usedKeys.add(key);
        byTitle.set(id, { ...book, key });
        renames[index].set(book.key, key);
        continue;
      }
      renames[index].set(book.key, kept.key);
      kept.started = earliest(kept.started, book.started);
      kept.finished = earliest(kept.finished, book.finished);
      kept.lastRead = Math.max(kept.lastRead ?? 0, book.lastRead ?? 0) || null;
      kept.seconds = Math.max(kept.seconds, book.seconds);
      kept.pages ||= book.pages;
    }
  });
  /** @param {number} index @param {string} key */
  const target = (index, key) => renames[index]?.get(key) ?? key;
  /** @type {Set<string>} */
  const seen = new Set();
  const readings = libraries
    .flatMap((l, i) => l.readings.map((r) => ({ ...r, book: target(i, r.book) })))
    .filter((r) => {
      const id = `${r.book}|${r.start}|${r.page}`;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  return {
    books: [...byTitle.values()],
    readings,
    highlights: libraries.flatMap((l, i) => l.highlights.map((h) => ({ ...h, book: target(i, h.book) }))),
    sources: [...new Set(libraries.flatMap((l) => l.sources))],
  };
}
