import { CARD, drawCard } from "./card.js";
import { bars, calendar } from "./charts.js";
import { hourLabel, hours, integer, plural } from "./format.js";
import { loadLibraries } from "./load.js";
import { review, yearsOf } from "./stats.js";

/**
 * @typedef {import("./library.js").Library} Library
 * @typedef {import("sql.js").SqlJsStatic} SqlJs
 */

/**
 * @template {typeof HTMLElement} T
 * @param {string} id @param {T} type
 * @returns {InstanceType<T>}
 */
function element(id, type) {
  const found = document.getElementById(id);
  if (!(found instanceof type)) throw new Error(`#${id} is missing`);
  return /** @type {InstanceType<T>} */ (found);
}

const MONTHS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];

const start = element("start", HTMLElement);
const reviewSection = element("review", HTMLElement);
const fileInput = element("file", HTMLInputElement);
const drop = element("drop", HTMLLabelElement);
const statusLine = element("status", HTMLParagraphElement);
const errorBox = element("error", HTMLParagraphElement);
const yearSelect = element("year", HTMLSelectElement);
const note = element("note", HTMLParagraphElement);
const card = element("card", HTMLCanvasElement);
const shareButton = element("share", HTMLButtonElement);

/** @type {Library | null} */
let library = null;
/** @type {Promise<SqlJs> | null} */
let sqlite = null;

function loadSqlite() {
  const init = /** @type {{ initSqlJs?: (config: object) => Promise<SqlJs> }} */ (/** @type {unknown} */ (globalThis)).initSqlJs;
  if (!init) return Promise.reject(new Error("The SQLite reader did not load. Reload the page and try again."));
  sqlite ??= init({ locateFile: (/** @type {string} */ file) => `vendor/${file}` });
  return sqlite;
}

/** @param {string} message */
function fail(message) {
  statusLine.hidden = true;
  errorBox.textContent = message;
  errorBox.hidden = false;
}

/** @param {Library} loaded */
function show(loaded) {
  const years = yearsOf(loaded);
  if (years.length === 0) {
    fail("No reading history found in these files. Read a few pages with statistics turned on and try again.");
    return;
  }
  library = loaded;
  statusLine.hidden = true;
  yearSelect.replaceChildren(...years.map((y) => new Option(String(y), String(y))));
  const lastYear = new Date().getFullYear() - 1;
  yearSelect.value = String(years.includes(lastYear) && new Date().getMonth() < 11 ? lastYear : years[0]);
  note.hidden = !(loaded.sources.length === 1 && loaded.sources[0] === "kobo");
  note.textContent = "Kobo keeps the total time per book, not the days you read, so the calendar, streaks and pages need KOReader statistics.";
  start.hidden = true;
  reviewSection.hidden = false;
  render();
  reviewSection.scrollIntoView({ behavior: "smooth" });
}

/** @param {FileList | File[]} files */
async function load(files) {
  errorBox.hidden = true;
  statusLine.hidden = false;
  statusLine.textContent = "Opening the database…";
  try {
    const SQL = await loadSqlite();
    const read = await Promise.all([...files].map(async (file) => ({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) })));
    show(loadLibraries(SQL, read));
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error));
  }
}

function render() {
  if (!library) return;
  const year = Number(yearSelect.value);
  const r = review(library, year);

  for (const node of reviewSection.querySelectorAll("[data-dated]")) /** @type {HTMLElement} */ (node).hidden = !r.dated;
  for (const node of reviewSection.querySelectorAll("[data-kobo]")) /** @type {HTMLElement} */ (node).hidden = r.dated && r.highlights === 0;

  element("nBooks", HTMLElement).textContent = integer(r.finished.length);
  element("nTime", HTMLElement).textContent = hours(r.seconds);
  element("nPages", HTMLElement).textContent = integer(r.pages);
  element("nDays", HTMLElement).textContent = integer(r.activeDays);
  element("nStreak", HTMLElement).textContent = plural(r.longestStreak, "day");
  element("nHighlights", HTMLElement).textContent = integer(r.highlights);
  const compare = element("nCompare", HTMLElement);
  const change = r.finished.length - r.previousFinished;
  compare.textContent = r.previousFinished ? `${change >= 0 ? "+" : ""}${change} vs ${year - 1}` : "";
  compare.className = change >= 0 ? "up" : "";

  const list = element("books", HTMLOListElement);
  list.replaceChildren(
    ...(r.finished.length
      ? r.finished.map((book) => {
          const li = document.createElement("li");
          const finished = new Date(/** @type {number} */ (book.finished));
          const detail = [book.author, `${MONTH_NAMES[finished.getMonth()]} ${finished.getDate()}`].filter(Boolean).join(" · ");
          li.append(Object.assign(document.createElement("strong"), { textContent: book.title }), Object.assign(document.createElement("span"), { textContent: detail }));
          return li;
        })
      : [Object.assign(document.createElement("li"), { textContent: "No book finished this year yet." })]),
  );

  element("months", HTMLDivElement).replaceChildren(
    bars(r.monthBooks, MONTHS, (value, i) => `${MONTH_NAMES[i]}: ${plural(value, "book")}`, "Books finished per month"),
  );
  element("hours", HTMLDivElement).replaceChildren(
    bars(r.hours, r.hours.map((_, h) => (h > 0 && h % 6 === 0 ? hourLabel(h) : "")), (value, h) => `${hourLabel(h)}: ${hours(value)}`, "Reading time by hour of the day"),
  );
  element("calendar", HTMLDivElement).replaceChildren(calendar(year, r.days));

  /** @type {[string, string][]} */
  const items = [];
  if (r.longestBook) items.push(["Longest book", `${r.longestBook.title} · ${plural(r.longestBook.pages, "page")}`]);
  if (r.quickest) items.push(["Fastest finish", `${r.quickest.book.title} · ${plural(r.quickest.days, "day")}`]);
  if (r.authors[0]) items.push(["Most read author", `${r.authors[0].name} · ${plural(r.authors[0].books, "book")}`]);
  if (r.dated && r.favoriteHour !== null) items.push(["Favorite time", `around ${hourLabel(r.favoriteHour)}`]);
  if (r.dated && r.favoriteWeekday !== null) items.push(["Favorite day", WEEKDAYS[r.favoriteWeekday]]);
  if (r.longestSitting > 0) items.push(["Longest sitting", hours(r.longestSitting)]);
  if (r.dated && r.activeDays) items.push(["Average per reading day", hours(r.seconds / r.activeDays)]);
  element("highlights", HTMLUListElement).replaceChildren(
    ...(items.length ? items : [["Nothing to highlight yet", ""]]).map(([label, value]) => {
      const li = document.createElement("li");
      li.append(Object.assign(document.createElement("span"), { textContent: label }), Object.assign(document.createElement("strong"), { textContent: value }));
      return li;
    }),
  );

  drawCard(card, r);
}

/** @returns {Promise<File | null>} */
function cardFile() {
  return new Promise((resolve) => {
    card.toBlob((blob) => resolve(blob && new File([blob], `readrecap-${yearSelect.value}.png`, { type: "image/png" })), "image/png");
  });
}

fileInput.addEventListener("change", () => {
  if (fileInput.files?.length) load(fileInput.files);
});
drop.addEventListener("dragover", (event) => {
  event.preventDefault();
  drop.classList.add("over");
});
drop.addEventListener("dragleave", () => drop.classList.remove("over"));
drop.addEventListener("drop", (event) => {
  event.preventDefault();
  drop.classList.remove("over");
  if (event.dataTransfer?.files.length) load(event.dataTransfer.files);
});

element("demo", HTMLButtonElement).addEventListener("click", async () => {
  const { demoLibrary } = await import("./demo.js");
  show(demoLibrary(new Date().getFullYear() - 1));
});
element("reset", HTMLButtonElement).addEventListener("click", () => {
  library = null;
  fileInput.value = "";
  reviewSection.hidden = true;
  start.hidden = false;
});
yearSelect.addEventListener("change", render);

element("download", HTMLButtonElement).addEventListener("click", async () => {
  const file = await cardFile();
  if (!file) return;
  const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: file.name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
});

shareButton.hidden = !("canShare" in navigator);
shareButton.addEventListener("click", async () => {
  const file = await cardFile();
  if (!file || !navigator.canShare?.({ files: [file] })) return;
  try {
    await navigator.share({ files: [file], title: `My ${yearSelect.value} in books` });
  } catch {}
});

card.width = CARD.width;
card.height = CARD.height;
