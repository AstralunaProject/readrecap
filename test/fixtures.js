import { createRequire } from "node:module";

/** @type {(config?: object) => Promise<import("sql.js").SqlJsStatic>} */
const initSqlJs = createRequire(import.meta.url)("sql.js");

export const SQL = await initSqlJs();

/** Schema of KOReader's plugins/statistics.koplugin. */
export const KOREADER_SCHEMA = `
CREATE TABLE book (id integer PRIMARY KEY autoincrement, title text, authors text, notes integer,
  last_open integer, highlights integer, pages integer, series text, language text, md5 text,
  total_read_time integer, total_read_pages integer);
CREATE TABLE page_stat_data (id_book integer, page integer NOT NULL DEFAULT 0, start_time integer NOT NULL DEFAULT 0,
  duration integer NOT NULL DEFAULT 0, total_pages integer NOT NULL DEFAULT 0,
  UNIQUE (id_book, page, start_time), FOREIGN KEY(id_book) REFERENCES book(id));`;

/** The columns of Kobo's content and Bookmark tables that the reader touches. */
export const KOBO_SCHEMA = `
CREATE TABLE content (ContentID TEXT PRIMARY KEY, ContentType INTEGER, Title TEXT, Attribution TEXT,
  ReadStatus INTEGER, DateLastRead TEXT, TimeSpentReading INTEGER, LastTimeStartedReading TEXT,
  LastTimeFinishedReading TEXT, ___NumPages INTEGER, ___PercentRead INTEGER);
CREATE TABLE Bookmark (BookmarkID TEXT PRIMARY KEY, VolumeID TEXT, ContentID TEXT, Text TEXT, Annotation TEXT,
  DateCreated TEXT, Type TEXT);`;

/**
 * Builds a database and returns its bytes, as if copied from the device.
 * @param {string} schema @param {string} inserts
 */
export function database(schema, inserts) {
  const db = new SQL.Database();
  db.exec(schema + inserts);
  const bytes = db.export();
  db.close();
  return bytes;
}

/**
 * Inserts page views reading `pages` pages of a book, one per minute from `start` (Unix seconds).
 * @param {number} book @param {number} from @param {number} pages @param {number} total @param {number} start
 */
export function pageViews(book, from, pages, total, start) {
  const values = [];
  for (let i = 0; i < pages; i++) values.push(`(${book}, ${from + i}, ${start + i * 60}, 55, ${total})`);
  return `INSERT INTO page_stat_data VALUES ${values.join(", ")};`;
}
