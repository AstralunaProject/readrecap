/** "123h 45m" for totals. @param {number} seconds */
export function hours(seconds) {
  const total = Math.round(seconds / 60);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h > 0 ? `${h.toLocaleString("en-US")}h ${m}m` : `${m}m`;
}

/** @param {number} value */
export function integer(value) {
  return Math.round(value).toLocaleString("en-US");
}

/** "9 pm" style label for an hour of the day. @param {number} hour */
export function hourLabel(hour) {
  const suffix = hour < 12 ? "am" : "pm";
  return `${hour % 12 === 0 ? 12 : hour % 12} ${suffix}`;
}

/** @param {number} n @param {string} one @param {string} [many] */
export function plural(n, one, many = `${one}s`) {
  return `${integer(n)} ${n === 1 ? one : many}`;
}
