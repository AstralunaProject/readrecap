/**
 * A made-up reader's year, so visitors without a device at hand can try the page. Public domain
 * books; the same year always gives the same history.
 * @typedef {import("./library.js").Library} Library
 * @typedef {import("./library.js").Book} Book
 * @typedef {import("./library.js").Reading} Reading
 */

const SHELF = [
  ["Frankenstein", "Mary Shelley", 280],
  ["The Picture of Dorian Gray", "Oscar Wilde", 250],
  ["Pride and Prejudice", "Jane Austen", 430],
  ["Dracula", "Bram Stoker", 420],
  ["The Time Machine", "H. G. Wells", 120],
  ["Jane Eyre", "Charlotte Brontë", 530],
  ["Moby-Dick", "Herman Melville", 640],
  ["The Great Gatsby", "F. Scott Fitzgerald", 190],
  ["Persuasion", "Jane Austen", 270],
  ["Heart of Darkness", "Joseph Conrad", 110],
  ["Crime and Punishment", "Fyodor Dostoevsky", 560],
  ["Wuthering Heights", "Emily Brontë", 400],
  ["The War of the Worlds", "H. G. Wells", 200],
  ["Little Women", "Louisa May Alcott", 520],
  ["The Count of Monte Cristo", "Alexandre Dumas", 1270],
  ["Emma", "Jane Austen", 480],
  ["Great Expectations", "Charles Dickens", 520],
  ["Middlemarch", "George Eliot", 880],
  ["Treasure Island", "Robert Louis Stevenson", 290],
  ["Anna Karenina", "Leo Tolstoy", 860],
  ["Alice's Adventures in Wonderland", "Lewis Carroll", 190],
  ["The Odyssey", "Homer", 540],
  ["Strange Case of Dr Jekyll and Mr Hyde", "Robert Louis Stevenson", 140],
  ["Don Quixote", "Miguel de Cervantes", 1020],
  ["Les Misérables", "Victor Hugo", 1460],
];

/** @param {number} seed */
function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** @param {number} year @returns {Library} */
export function demoLibrary(year) {
  const rand = random(year * 7);
  /** @type {Book[]} */
  const books = [];
  /** @type {Reading[]} */
  const readings = [];
  let shelfIndex = 0;
  /** @type {{ book: Book, page: number } | null} */
  let current = null;

  for (let day = new Date(year, 0, 1); day.getFullYear() === year; day.setDate(day.getDate() + 1)) {
    if (rand() < (day.getDay() === 5 ? 0.45 : 0.18)) continue;
    if (!current) {
      const [title, author, pages] = SHELF[shelfIndex % SHELF.length];
      shelfIndex++;
      const book = { key: `demo:${shelfIndex}`, title: String(title), author: String(author), pages: Number(pages), source: /** @type {const} */ ("koreader"), started: null, finished: null, lastRead: null, seconds: 0 };
      books.push(book);
      current = { book, page: 1 };
    }
    const weekend = day.getDay() === 0 || day.getDay() === 6;
    const sittings = weekend && rand() < 0.5 ? 2 : 1;
    for (let s = 0; s < sittings && current; s++) {
      const start = new Date(day);
      start.setHours(s === 0 ? (weekend ? 10 : 21) : 15, Math.floor(rand() * 50));
      let time = start.getTime();
      const pages = Math.round((weekend ? 30 : 14) + rand() * 25);
      for (let i = 0; i < pages && current; i++) {
        const seconds = Math.round(55 + rand() * 40);
        const { book } = current;
        readings.push({ book: book.key, start: time, seconds, page: current.page });
        book.started ??= time;
        book.lastRead = time;
        book.seconds += seconds;
        time += seconds * 1000;
        current.page++;
        if (current.page > book.pages) {
          book.finished = time;
          current = null;
        }
      }
    }
  }
  return { books, readings, highlights: [], sources: ["koreader"] };
}
