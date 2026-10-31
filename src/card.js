import { hours, integer } from "./format.js";

/**
 * @typedef {import("./stats.js").Review} Review
 * @typedef {import("./library.js").Book} Book
 */

export const CARD = { width: 1080, height: 1350 };
const SPINES = ["#f2b84b", "#5fb3a1", "#e0775a", "#8fa6e8", "#d9c6a5", "#b07cc6", "#7fc77a", "#e8a1b8"];

/**
 * @param {CanvasRenderingContext2D} ctx @param {string} text @param {number} maxWidth
 */
function fit(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

/**
 * The year's finished books as spines on a shelf, taller for longer books.
 * @param {CanvasRenderingContext2D} ctx @param {Book[]} books
 * @param {{ x: number, y: number, width: number, height: number }} area
 */
function shelf(ctx, books, { x, y, width, height }) {
  const shown = books.slice(0, 28);
  const base = y + height;
  ctx.fillStyle = "#3a2c1d";
  ctx.fillRect(x - 20, base, width + 40, 18);
  if (shown.length === 0) return;
  const gap = 6;
  const spine = Math.min(84, Math.max(26, (width - gap * (shown.length - 1)) / shown.length));
  const used = shown.length * spine + gap * (shown.length - 1);
  const longest = Math.max(...shown.map((b) => b.pages), 1);
  let left = x + (width - used) / 2;
  shown.forEach((book, index) => {
    const tall = book.pages ? 0.5 + 0.5 * Math.sqrt(book.pages / longest) : 0.7;
    const h = height * tall;
    ctx.fillStyle = SPINES[index % SPINES.length];
    ctx.fillRect(left, base - h, spine, h);
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.fillRect(left, base - h + 14, spine, 4);
    ctx.fillRect(left, base - 22, spine, 4);
    if (spine >= 34) {
      ctx.save();
      ctx.translate(left + spine / 2 + 9, base - 34);
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = "#1b1610";
      ctx.font = `700 ${Math.min(26, spine * 0.5)}px "Inter", system-ui, sans-serif`;
      ctx.fillText(fit(ctx, book.title, h - 60), 0, 0);
      ctx.restore();
    }
    left += spine + gap;
  });
}

/**
 * Portrait card sized for Instagram stories and posts.
 * @param {HTMLCanvasElement} canvas @param {Review} review
 */
export function drawCard(canvas, review) {
  canvas.width = CARD.width;
  canvas.height = CARD.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const background = ctx.createLinearGradient(0, 0, CARD.width, CARD.height);
  background.addColorStop(0, "#0f1714");
  background.addColorStop(1, "#1d1a12");
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, CARD.width, CARD.height);

  const font = (/** @type {number} */ size, weight = 700) => `${weight} ${size}px "Inter", system-ui, sans-serif`;
  ctx.fillStyle = "#ffffff";
  ctx.font = font(120, 800);
  ctx.fillText(String(review.year), 72, 170);
  ctx.fillStyle = "#c9bfa6";
  ctx.font = font(44, 500);
  ctx.fillText("in books", 76, 236);

  shelf(ctx, review.finished, { x: 72, y: 300, width: 936, height: 560 });

  const stats = [
    ["Books finished", integer(review.finished.length)],
    ["Time reading", hours(review.seconds)],
    review.dated ? ["Pages", integer(review.pages)] : ["Highlights", integer(review.highlights)],
    review.dated ? ["Reading days", integer(review.activeDays)] : ["Top author", review.authors[0]?.name ?? "—"],
    review.dated ? ["Longest streak", `${review.longestStreak} days`] : ["", ""],
  ];
  stats.forEach(([label, value], index) => {
    if (!label) return;
    const x = 72 + (index % 3) * 330;
    const y = 970 + Math.floor(index / 3) * 150;
    ctx.fillStyle = "#9c937c";
    ctx.font = font(28, 500);
    ctx.fillText(label.toUpperCase(), x, y);
    ctx.fillStyle = "#ffffff";
    ctx.font = font(52, 800);
    ctx.fillText(fit(ctx, value, 310), x, y + 60);
  });

  ctx.fillStyle = "#f2b84b";
  ctx.font = font(30, 700);
  ctx.textAlign = "right";
  ctx.fillText("readrecap", CARD.width - 72, CARD.height - 50);
  ctx.textAlign = "left";
}
