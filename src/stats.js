/**
 * @typedef {import("./library.js").Library} Library
 * @typedef {import("./library.js").Book} Book
 * @typedef {import("./library.js").Reading} Reading
 * @typedef {{
 *   year: number,
 *   finished: Book[],
 *   seconds: number,
 *   pages: number,
 *   dated: boolean,
 *   days: Map<string, number>,
 *   activeDays: number,
 *   longestStreak: number,
 *   longestSitting: number,
 *   monthBooks: number[],
 *   monthSeconds: number[],
 *   hours: number[],
 *   favoriteHour: number | null,
 *   favoriteWeekday: number | null,
 *   longestBook: Book | null,
 *   quickest: { book: Book, days: number } | null,
 *   authors: { name: string, books: number }[],
 *   highlights: number,
 *   previousFinished: number,
 * }} Review
 */

const DAY_MS = 86_400_000;
/** A pause longer than this ends a reading sitting. */
const SITTING_GAP_MS = 10 * 60_000;

/** @param {number} time */
export function dayKey(time) {
  const date = new Date(time);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** @param {number} time */
const yearOf = (time) => new Date(time).getFullYear();

/** @param {Library} library */
export function yearsOf(library) {
  const times = [
    ...library.readings.map((r) => r.start),
    ...library.books.flatMap((b) => [b.finished ?? b.lastRead ?? []].flat()),
  ];
  return [...new Set(times.map(yearOf))].sort((a, b) => b - a);
}

/** @param {string[]} keys sorted YYYY-MM-DD */
export function longestStreak(keys) {
  let best = 0;
  let current = 0;
  let previous = -Infinity;
  for (const key of keys) {
    const [y, m, d] = key.split("-").map(Number);
    const day = Date.UTC(y, m - 1, d) / DAY_MS;
    current = day === previous + 1 ? current + 1 : 1;
    best = Math.max(best, current);
    previous = day;
  }
  return best;
}

/**
 * Longest stretch of reading without a break, in seconds, across books.
 * @param {Reading[]} readings sorted by start
 */
export function longestSitting(readings) {
  let best = 0;
  let current = 0;
  let end = -Infinity;
  for (const reading of readings) {
    current = reading.start - end > SITTING_GAP_MS ? reading.seconds : current + reading.seconds;
    best = Math.max(best, current);
    end = reading.start + reading.seconds * 1000;
  }
  return best;
}

/** @param {number[]} values */
function busiest(values) {
  const top = Math.max(...values);
  return top > 0 ? values.indexOf(top) : null;
}

/**
 * @param {Library} library @param {number} year
 * @returns {Review}
 */
export function review(library, year) {
  const readings = library.readings.filter((r) => yearOf(r.start) === year).sort((a, b) => a.start - b.start);
  const withHistory = new Set(library.readings.map((r) => r.book));
  const finished = library.books
    .filter((b) => b.finished !== null && yearOf(b.finished) === year)
    .sort((a, b) => /** @type {number} */ (a.finished) - /** @type {number} */ (b.finished));

  /** @type {Map<string, number>} */
  const days = new Map();
  /** @type {Map<string, Set<string>>} */
  const pagesByDay = new Map();
  const monthSeconds = Array.from({ length: 12 }, () => 0);
  const hours = Array.from({ length: 24 }, () => 0);
  const weekdays = Array.from({ length: 7 }, () => 0);
  let seconds = 0;

  for (const reading of readings) {
    const date = new Date(reading.start);
    const key = dayKey(reading.start);
    days.set(key, (days.get(key) ?? 0) + reading.seconds);
    const pages = pagesByDay.get(key) ?? new Set();
    pages.add(`${reading.book}:${reading.page}`);
    pagesByDay.set(key, pages);
    monthSeconds[date.getMonth()] += reading.seconds;
    hours[date.getHours()] += reading.seconds;
    weekdays[date.getDay()] += reading.seconds;
    seconds += reading.seconds;
  }

  // Books with no dated history (Kobo) count their whole time in the year they were finished or last opened.
  for (const book of library.books) {
    const when = book.finished ?? book.lastRead;
    if (withHistory.has(book.key) || when === null || yearOf(when) !== year) continue;
    seconds += book.seconds;
    monthSeconds[new Date(when).getMonth()] += book.seconds;
  }

  const monthBooks = Array.from({ length: 12 }, () => 0);
  for (const book of finished) monthBooks[new Date(/** @type {number} */ (book.finished)).getMonth()]++;

  /** @type {{ book: Book, days: number } | null} */
  let quickest = null;
  for (const book of finished) {
    if (book.started === null || book.pages < 50) continue;
    const span = Math.max(1, Math.ceil((/** @type {number} */ (book.finished) - book.started) / DAY_MS));
    if (!quickest || span < quickest.days) quickest = { book, days: span };
  }

  /** @type {Map<string, number>} */
  const authors = new Map();
  for (const book of finished) {
    for (const name of book.author.split(/,\s*|\s*&\s*/).filter(Boolean)) authors.set(name, (authors.get(name) ?? 0) + 1);
  }

  return {
    year,
    finished,
    seconds,
    pages: [...pagesByDay.values()].reduce((sum, set) => sum + set.size, 0),
    dated: readings.length > 0,
    days,
    activeDays: days.size,
    longestStreak: longestStreak([...days.keys()].sort()),
    longestSitting: longestSitting(readings),
    monthBooks,
    monthSeconds,
    hours,
    favoriteHour: busiest(hours),
    favoriteWeekday: busiest(weekdays),
    longestBook: finished.reduce((/** @type {Book | null} */ best, b) => (b.pages > (best?.pages ?? 0) ? b : best), null),
    quickest,
    authors: [...authors.entries()]
      .map(([name, books]) => ({ name, books }))
      .sort((a, b) => b.books - a.books || a.name.localeCompare(b.name))
      .slice(0, 3),
    highlights: library.highlights.filter((h) => yearOf(h.created) === year).length,
    previousFinished: library.books.filter((b) => b.finished !== null && yearOf(b.finished) === year - 1).length,
  };
}
