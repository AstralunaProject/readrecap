import { count, rows, text } from "./library.js";

/**
 * @typedef {import("./library.js").Library} Library
 * @typedef {import("./library.js").Book} Book
 * @typedef {import("./library.js").Reading} Reading
 * @typedef {import("sql.js").Database} Database
 */

/**
 * The statistics plugin does not record when a book is finished. A book counts as finished the
 * first time a page within the last 2% (at least the last 2 pages) is read.
 * @param {number} page @param {number} total
 */
export function isLastPages(page, total) {
  return total > 0 && page >= total - Math.max(2, Math.ceil(total * 0.02));
}

/**
 * Reads KOReader's statistics.sqlite3 (plugins/statistics.koplugin): one `page_stat_data` row per
 * page view, with `start_time` in Unix seconds and `duration` in seconds.
 * @param {Database} db
 * @returns {Library}
 */
export function readKoreader(db) {
  /** @type {Map<number, Book>} */
  const books = new Map();
  for (const row of rows(db, "SELECT id, title, authors, pages, total_read_time FROM book")) {
    const id = Number(row.id);
    books.set(id, {
      key: `koreader:${id}`,
      title: text(row.title) || "Untitled",
      author: text(row.authors).split("\n").filter(Boolean).join(", "),
      pages: count(row.pages),
      source: "koreader",
      started: null,
      finished: null,
      lastRead: null,
      seconds: count(row.total_read_time),
    });
  }

  /** @type {Reading[]} */
  const readings = [];
  const views = rows(db, "SELECT id_book, page, start_time, duration, total_pages FROM page_stat_data WHERE duration > 0 ORDER BY start_time");
  for (const view of views) {
    const book = books.get(Number(view.id_book));
    if (!book) continue;
    const start = count(view.start_time) * 1000;
    const page = count(view.page);
    readings.push({ book: book.key, start, seconds: count(view.duration), page });
    book.started ??= start;
    book.lastRead = start;
    if (book.finished === null && isLastPages(page, count(view.total_pages) || book.pages)) book.finished = start;
  }
  for (const book of books.values()) {
    if (book.seconds === 0) book.seconds = readings.filter((r) => r.book === book.key).reduce((sum, r) => sum + r.seconds, 0);
  }

  return { books: [...books.values()].filter((b) => b.started !== null || b.seconds > 0), readings, highlights: [], sources: ["koreader"] };
}
