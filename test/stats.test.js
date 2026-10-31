import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { hourLabel, hours, plural } from "../src/format.js";
import { dayKey, longestSitting, longestStreak, review, yearsOf } from "../src/stats.js";

/** @typedef {import("../src/library.js").Book} Book */

/** @param {Partial<Book> & { key: string }} fields @returns {Book} */
function book(fields) {
  return { title: fields.key, author: "", pages: 300, source: "koreader", started: null, finished: null, lastRead: null, seconds: 0, ...fields };
}

describe("stats", () => {
  test("local days, streaks and sittings", () => {
    assert.equal(process.env.TZ, "UTC", "run tests through npm test");
    assert.equal(dayKey(Date.UTC(2025, 0, 1, 23, 59)), "2025-01-01");
    assert.equal(longestStreak(["2025-02-27", "2025-02-28", "2025-03-01", "2025-03-03"]), 3);
    const minute = 60_000;
    assert.equal(longestSitting([
      { book: "a", start: 0, seconds: 50, page: 1 },
      { book: "b", start: minute, seconds: 50, page: 1 },
      { book: "a", start: 30 * minute, seconds: 40, page: 2 },
    ]), 100);
  });

  test("year review mixes dated KOReader history with Kobo totals", () => {
    const at = (/** @type {string} */ iso) => Date.parse(iso);
    const library = {
      sources: /** @type {const} */ (["koreader", "kobo"]).slice(),
      books: [
        book({ key: "k1", title: "Piranesi", author: "Susanna Clarke", pages: 270, started: at("2025-01-10T21:00:00Z"), finished: at("2025-01-14T22:00:00Z"), seconds: 600 }),
        book({ key: "k2", title: "Dune", author: "Frank Herbert", pages: 600, started: at("2025-03-01T21:00:00Z"), finished: at("2025-04-20T21:00:00Z") }),
        book({ key: "b1", source: "kobo", title: "Klara", author: "Kazuo Ishiguro & Susanna Clarke", pages: 0, finished: at("2025-06-02T10:00:00Z"), seconds: 7200 }),
        book({ key: "b2", source: "kobo", title: "Old", finished: at("2024-08-01T10:00:00Z"), seconds: 3600 }),
        book({ key: "b3", source: "kobo", title: "Still reading", lastRead: at("2025-07-01T10:00:00Z"), seconds: 1800 }),
      ],
      readings: [
        { book: "k1", start: at("2025-01-10T21:00:00Z"), seconds: 300, page: 1 },
        { book: "k1", start: at("2025-01-10T21:05:00Z"), seconds: 200, page: 1 },
        { book: "k1", start: at("2025-01-11T21:00:00Z"), seconds: 100, page: 2 },
        { book: "k2", start: at("2025-03-01T08:00:00Z"), seconds: 400, page: 1 },
      ],
      highlights: [{ book: "b1", created: at("2025-05-30T10:00:00Z") }, { book: "b1", created: at("2024-05-30T10:00:00Z") }],
    };
    assert.deepEqual(yearsOf(library), [2025, 2024]);
    const r = review(library, 2025);
    assert.deepEqual(r.finished.map((b) => b.title), ["Piranesi", "Dune", "Klara"]);
    assert.equal(r.seconds, 1000 + 7200 + 1800);
    assert.equal(r.pages, 3);
    assert.equal(r.activeDays, 3);
    assert.equal(r.longestStreak, 2);
    assert.equal(r.longestSitting, 500);
    assert.equal(r.favoriteHour, 21);
    assert.deepEqual(r.monthBooks.slice(0, 6), [1, 0, 0, 1, 0, 1]);
    assert.equal(r.monthSeconds[5], 7200);
    assert.equal(r.longestBook?.title, "Dune");
    assert.deepEqual(r.quickest && [r.quickest.book.title, r.quickest.days], ["Piranesi", 5]);
    assert.deepEqual(r.authors[0], { name: "Susanna Clarke", books: 2 });
    assert.equal(r.highlights, 1);
    assert.equal(r.previousFinished, 1);
    assert.equal(r.dated, true);
  });
});

describe("format", () => {
  test("labels", () => {
    assert.equal(hours(3 * 3600 + 7 * 60), "3h 7m");
    assert.equal(hours(1500), "25m");
    assert.equal(hourLabel(0), "12 am");
    assert.equal(hourLabel(21), "9 pm");
    assert.equal(plural(1, "book"), "1 book");
    assert.equal(plural(1200, "page"), "1,200 pages");
  });
});
