import { columnsOf, count, rows, text } from "./library.js";

/**
 * @typedef {import("./library.js").Library} Library
 * @typedef {import("./library.js").Book} Book
 * @typedef {import("sql.js").Database} Database
 */

const BOOK = 6;
const FINISHED = 2;

/**
 * Kobo writes "2024-01-15T14:30:00Z", "2024-01-15T14:30:00.000" or "2024-01-15 14:30:00.000+00:00",
 * always in UTC.
 * @param {unknown} value
 */
export function parseKoboDate(value) {
  const raw = text(value);
  if (!raw) return null;
  const iso = raw.replace(" ", "T");
  const parsed = Date.parse(/(Z|[+-]\d\d:?\d\d)$/.test(iso) ? iso : `${iso}Z`);
  return Number.isNaN(parsed) || parsed <= 0 ? null : parsed;
}

/**
 * Reads KoboReader.sqlite from the hidden .kobo folder. Only totals per book exist: Kobo keeps
 * the time spent on each book, not when it was spent.
 * @param {Database} db
 * @returns {Library}
 */
export function readKobo(db) {
  const columns = columnsOf(db, "content");
  /** @param {string} name */
  const pick = (name) => (columns.has(name) ? name : `NULL AS ${name}`);
  const fields = [
    "ContentID", "Title", "Attribution", "ReadStatus", "DateLastRead", "TimeSpentReading",
    "LastTimeStartedReading", "LastTimeFinishedReading", "___NumPages", "___PercentRead",
  ].map(pick);

  /** @type {Book[]} */
  const books = [];
  for (const row of rows(db, `SELECT ${fields.join(", ")} FROM content WHERE ContentType = ${BOOK}`)) {
    const status = Number(row.ReadStatus);
    const seconds = count(row.TimeSpentReading);
    const lastRead = parseKoboDate(row.DateLastRead);
    if (status === 0 && seconds === 0) continue;
    books.push({
      key: `kobo:${text(row.ContentID)}`,
      title: text(row.Title) || "Untitled",
      author: text(row.Attribution),
      pages: count(row.___NumPages),
      source: "kobo",
      started: parseKoboDate(row.LastTimeStartedReading),
      finished: status === FINISHED ? (parseKoboDate(row.LastTimeFinishedReading) ?? lastRead) : null,
      lastRead,
      seconds,
    });
  }

  const known = new Set(books.map((b) => b.key));
  const highlights = columnsOf(db, "Bookmark").size
    ? rows(db, "SELECT VolumeID, DateCreated FROM Bookmark WHERE Text IS NOT NULL AND trim(Text) != ''").flatMap((row) => {
        const created = parseKoboDate(row.DateCreated);
        const book = `kobo:${text(row.VolumeID)}`;
        return created && known.has(book) ? [{ book, created }] : [];
      })
    : [];

  return { books, readings: [], highlights, sources: ["kobo"] };
}
