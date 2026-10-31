import { readKobo } from "./kobo.js";
import { readKoreader } from "./koreader.js";
import { merge, rows } from "./library.js";

/**
 * @typedef {import("./library.js").Library} Library
 * @typedef {import("sql.js").SqlJsStatic} SqlJs
 */

/**
 * Opens each SQLite file, tells KOReader and Kobo databases apart by their tables, and merges them.
 * @param {SqlJs} SQL @param {{ name: string, bytes: Uint8Array }[]} files
 * @returns {Library}
 */
export function loadLibraries(SQL, files) {
  /** @type {Library[]} */
  const libraries = [];
  for (const file of files) {
    let db;
    try {
      db = new SQL.Database(file.bytes);
      const tables = new Set(rows(db, "SELECT name FROM sqlite_master WHERE type IN ('table', 'view')").map((r) => String(r.name)));
      if (tables.has("page_stat_data") && tables.has("book")) libraries.push(readKoreader(db));
      else if (tables.has("content")) libraries.push(readKobo(db));
      else throw new Error(`${file.name} is not a KOReader statistics or Kobo database.`);
    } catch (error) {
      if (error instanceof Error && error.message.includes(file.name)) throw error;
      throw new Error(`${file.name} could not be opened as a SQLite database.`);
    } finally {
      db?.close();
    }
  }
  return merge(libraries);
}
