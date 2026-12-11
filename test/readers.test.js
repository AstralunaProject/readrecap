import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { parseKoboDate, readKobo } from "../src/kobo.js";
import { isLastPages, readKoreader } from "../src/koreader.js";
import { merge } from "../src/library.js";
import { loadLibraries } from "../src/load.js";
import { database, KOBO_SCHEMA, KOREADER_SCHEMA, pageViews, SQL } from "./fixtures.js";

const JAN_10 = Date.UTC(2025, 0, 10, 21) / 1000;
const FEB_02 = Date.UTC(2025, 1, 2, 21) / 1000;

function koreaderBytes() {
  return database(KOREADER_SCHEMA, `
    INSERT INTO book (id, title, authors, pages, total_read_time) VALUES
      (1, 'Piranesi', 'Susanna Clarke', 100, 0),
      (2, 'Dune', 'Frank Herbert\nBrian Herbert', 600, 0),
      (3, 'Never opened', 'Nobody', 50, 0);
    ${pageViews(1, 1, 60, 100, JAN_10)}
    ${pageViews(1, 61, 40, 100, FEB_02)}
    ${pageViews(2, 1, 30, 600, FEB_02 + 7200)}
    INSERT INTO page_stat_data VALUES (2, 31, ${FEB_02 + 9000}, 0, 600);`);
}

describe("koreader", () => {
  test("finds the last pages with a 2% margin", () => {
    assert.equal(isLastPages(98, 100), true);
    assert.equal(isLastPages(97, 100), false);
    assert.equal(isLastPages(490, 500), true);
    assert.equal(isLastPages(5, 0), false);
  });

  test("reads books, page views and infers the finish", () => {
    const db = new SQL.Database(koreaderBytes());
    const library = readKoreader(db);
    db.close();
    assert.deepEqual(library.books.map((b) => b.title), ["Piranesi", "Dune"]);
    const [piranesi, dune] = library.books;
    assert.equal(piranesi.started, JAN_10 * 1000);
    assert.equal(piranesi.finished, (FEB_02 + 37 * 60) * 1000);
    assert.equal(piranesi.seconds, 100 * 55);
    assert.equal(dune.author, "Frank Herbert, Brian Herbert");
    assert.equal(dune.finished, null);
    assert.equal(library.readings.length, 130);
  });
});

describe("kobo", () => {
  test("parses the date formats Kobo writes", () => {
    const expected = Date.UTC(2024, 0, 15, 14, 30);
    assert.equal(parseKoboDate("2024-01-15T14:30:00Z"), expected);
    assert.equal(parseKoboDate("2024-01-15T14:30:00.000"), expected);
    assert.equal(parseKoboDate("2024-01-15 14:30:00.000+00:00"), expected);
    assert.equal(parseKoboDate(""), null);
    assert.equal(parseKoboDate("1970-01-01T00:00:00Z"), null);
  });

  test("reads finished and in-progress books and dated highlights", () => {
    const bytes = database(KOBO_SCHEMA, `
      INSERT INTO content VALUES
        ('book-1', 6, 'Klara and the Sun', 'Kazuo Ishiguro', 2, '2025-03-04T20:00:00Z', 30000, '2025-02-20T20:00:00Z', '2025-03-04T21:15:00Z', 300, 100),
        ('book-1!ch1', 9, 'Chapter 1', '', 0, NULL, 0, NULL, NULL, 0, 0),
        ('book-2', 6, 'Middlemarch', 'George Eliot', 1, '2025-05-01T20:00:00.000', 9000, NULL, NULL, 900, 30),
        ('book-3', 6, 'Sample', '', 0, NULL, 0, NULL, NULL, 0, 0);
      INSERT INTO Bookmark VALUES
        ('h1', 'book-1', 'book-1!ch1', 'a highlighted line', NULL, '2025-02-25T21:00:00.000', 'highlight'),
        ('h2', 'book-1', 'book-1!ch1', NULL, NULL, '2025-02-26T21:00:00.000', 'dogear');`);
    const db = new SQL.Database(bytes);
    const library = readKobo(db);
    db.close();
    assert.deepEqual(library.books.map((b) => [b.title, b.finished, b.seconds]), [
      ["Klara and the Sun", Date.UTC(2025, 2, 4, 21, 15), 30000],
      ["Middlemarch", null, 9000],
    ]);
    assert.deepEqual(library.highlights, [{ book: "kobo:book-1", created: Date.UTC(2025, 1, 25, 21) }]);
  });

  test("works with firmware that lacks the newer columns", () => {
    const bytes = database(
      `CREATE TABLE content (ContentID TEXT, ContentType INTEGER, Title TEXT, Attribution TEXT, ReadStatus INTEGER, DateLastRead TEXT, TimeSpentReading INTEGER);`,
      `INSERT INTO content VALUES ('b', 6, 'Old', 'A', 2, '2019-06-01T10:00:00Z', 100);`,
    );
    const db = new SQL.Database(bytes);
    const [book] = readKobo(db).books;
    db.close();
    assert.equal(book.finished, Date.UTC(2019, 5, 1, 10));
  });
});

describe("loadLibraries", () => {
  test("detects each database and merges the same book read in both", () => {
    const kobo = database(KOBO_SCHEMA, `INSERT INTO content VALUES ('x', 6, 'piranesi', 'susanna clarke', 2, '2024-12-01T10:00:00Z', 4000, NULL, '2024-12-01T10:00:00Z', 0, 100);`);
    const library = loadLibraries(SQL, [
      { name: "statistics.sqlite3", bytes: koreaderBytes() },
      { name: "KoboReader.sqlite", bytes: kobo },
    ]);
    assert.deepEqual(library.sources, ["koreader", "kobo"]);
    const piranesi = library.books.find((b) => b.title === "Piranesi");
    assert.equal(piranesi?.finished, Date.UTC(2024, 11, 1, 10));
    assert.equal(library.books.length, 2);
  });

  test("rejects files that are not one of the two databases", () => {
    const other = database("CREATE TABLE notes (id integer);", "");
    assert.throws(() => loadLibraries(SQL, [{ name: "notes.db", bytes: other }]), /notes\.db is not a KOReader/);
    assert.throws(() => loadLibraries(SQL, [{ name: "photo.jpg", bytes: new Uint8Array([1, 2, 3]) }]), /photo\.jpg could not be opened/);
  });

  test("two KOReader files that reuse the same book ids keep each book's time apart", () => {
    const phone = database(KOREADER_SCHEMA, `
      INSERT INTO book (id, title, authors, pages, total_read_time) VALUES (1, 'Piranesi', 'Susanna Clarke', 100, 0), (2, 'Dune', 'Frank Herbert', 600, 0);
      ${pageViews(1, 1, 10, 100, JAN_10)}
      ${pageViews(2, 1, 20, 600, FEB_02)}`);
    const tablet = database(KOREADER_SCHEMA, `
      INSERT INTO book (id, title, authors, pages, total_read_time) VALUES (1, 'Dune', 'Frank Herbert', 600, 0), (2, 'Emma', 'Jane Austen', 400, 0);
      ${pageViews(1, 21, 30, 600, FEB_02 + 86400)}
      ${pageViews(2, 1, 40, 400, FEB_02 + 2 * 86400)}`);
    const library = loadLibraries(SQL, [
      { name: "phone.sqlite3", bytes: phone },
      { name: "tablet.sqlite3", bytes: tablet },
    ]);
    /** @param {string} title */
    const secondsOf = (title) => {
      const book = library.books.find((b) => b.title === title);
      return library.readings.filter((r) => r.book === book?.key).reduce((sum, r) => sum + r.seconds, 0);
    };
    assert.equal(library.books.length, 3);
    assert.equal(new Set(library.books.map((b) => b.key)).size, 3);
    assert.equal(secondsOf("Piranesi"), 10 * 55);
    assert.equal(secondsOf("Dune"), 50 * 55);
    assert.equal(secondsOf("Emma"), 40 * 55);
    assert.equal(library.readings.length, 100);
  });

  test("the same page view found in two synced files counts once", () => {
    const once = loadLibraries(SQL, [{ name: "a.sqlite3", bytes: koreaderBytes() }]);
    const twice = loadLibraries(SQL, [
      { name: "a.sqlite3", bytes: koreaderBytes() },
      { name: "b.sqlite3", bytes: koreaderBytes() },
    ]);
    assert.equal(twice.readings.length, once.readings.length);
    assert.equal(twice.books.length, once.books.length);
  });

  test("merge keeps readings pointing at the surviving book", () => {
    const book = { title: "A", author: "B", pages: 1, source: /** @type {const} */ ("koreader"), started: 5, finished: null, lastRead: 5, seconds: 1 };
    const merged = merge([
      { books: [{ ...book, key: "k:1" }], readings: [], highlights: [], sources: ["koreader"] },
      { books: [{ ...book, key: "k:2", finished: 9 }], readings: [{ book: "k:2", start: 9, seconds: 1, page: 1 }], highlights: [], sources: ["koreader"] },
    ]);
    assert.equal(merged.books.length, 1);
    assert.equal(merged.books[0].finished, 9);
    assert.equal(merged.readings[0].book, "k:1");
  });
});
