/** Small SVG charts built with the DOM, so they scale, print and follow the page colors. */

const SVG = "http://www.w3.org/2000/svg";
const DAY_MS = 86_400_000;

/**
 * @template {keyof SVGElementTagNameMap} K
 * @param {K} name @param {Record<string, string | number>} attributes @param {string} [text]
 */
function node(name, attributes, text) {
  const element = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  if (text !== undefined) element.textContent = text;
  return element;
}

/**
 * @param {number[]} values @param {string[]} labels @param {(value: number, index: number) => string} tooltip
 * @param {string} title
 */
export function bars(values, labels, tooltip, title) {
  const width = 600;
  const height = 200;
  const top = Math.max(...values, 1);
  const svg = node("svg", { viewBox: `0 0 ${width} ${height}`, role: "img", class: "chart" });
  svg.append(node("title", {}, title));
  const slot = width / values.length;
  values.forEach((value, index) => {
    const barHeight = Math.max(value > 0 ? 3 : 0, (value / top) * (height - 44));
    const x = index * slot + slot * 0.16;
    const bar = node("rect", { x, y: height - 22 - barHeight, width: slot * 0.68, height: barHeight, rx: 3, class: "bar" });
    bar.append(node("title", {}, tooltip(value, index)));
    svg.append(bar);
    if (labels[index]) svg.append(node("text", { x: x + slot * 0.34, y: height - 5, "text-anchor": "middle", class: "axis" }, labels[index]));
  });
  return svg;
}

/**
 * GitHub-style calendar: one column per week, Monday on top.
 * @param {number} year @param {Map<string, number>} days seconds per local date
 */
export function calendar(year, days) {
  const cell = 11;
  const gap = 3;
  const first = new Date(year, 0, 1);
  const offset = (first.getDay() + 6) % 7;
  const weeks = Math.ceil((offset + (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / DAY_MS) / 7);
  const svg = node("svg", { viewBox: `0 0 ${weeks * (cell + gap)} ${7 * (cell + gap)}`, role: "img", class: "calendar" });
  svg.append(node("title", {}, "Reading days"));
  const values = [...days.values()].sort((a, b) => a - b);
  /** @param {number} q */
  const level = (q) => values[Math.floor(q * (values.length - 1))] ?? 0;
  const steps = [level(0.25), level(0.5), level(0.75)];

  for (let date = new Date(first); date.getFullYear() === year; date.setDate(date.getDate() + 1)) {
    const index = offset + Math.round((Date.UTC(year, date.getMonth(), date.getDate()) - Date.UTC(year, 0, 1)) / DAY_MS);
    const key = `${year}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    const seconds = days.get(key) ?? 0;
    const intensity = seconds === 0 ? 0 : 1 + steps.filter((step) => seconds > step).length;
    const square = node("rect", {
      x: Math.floor(index / 7) * (cell + gap),
      y: (index % 7) * (cell + gap),
      width: cell,
      height: cell,
      rx: 2,
      class: `day l${intensity}`,
    });
    square.append(node("title", {}, `${key}: ${seconds ? `${Math.round(seconds / 60)} min` : "no reading"}`));
    svg.append(square);
  }
  return svg;
}
