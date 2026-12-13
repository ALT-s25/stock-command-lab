const palette = {
  ink: "#e5e2d5",
  muted: "#a29f91",
  grid: "#474941",
  volume: "#737568",
  accent: "#d4fa64"
};

function escape(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function dimension(value, fallback, minimum) {
  return Number.isFinite(value) && value >= minimum ? value : fallback;
}

function points(history) {
  if (!Array.isArray(history)) return [];
  return history.flatMap(row => {
    if (!row) return [];
    const [date, close, volume] = Array.isArray(row)
      ? row : [row.date, row.close, row.volume];
    if (!date || close == null || close === "" || !Number.isFinite(+close)) return [];
    return [{
      date: String(date).slice(0, 10),
      close: +close,
      volume: volume != null && volume !== "" && Number.isFinite(+volume) && +volume >= 0
        ? +volume : null
    }];
  }).sort((a, b) => a.date.localeCompare(b.date));
}

function selectedIndex(data, date) {
  if (!date) return data.length - 1;
  const wanted = String(date).slice(0, 10);
  return data.findLastIndex(point => point.date <= wanted);
}

function svg(width, height, title, content) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escape(title)}" style="display:block" font-family="ui-monospace, SFMono-Regular, Consolas, monospace"><title>${escape(title)}</title>${content}</svg>`;
}

const xy = number => number.toFixed(2);
const fmt = number => number.toLocaleString("zh-CN", { maximumFractionDigits: 2 });

function series(data, left, right, top, bottom, padded = false) {
  const prices = data.map(point => point.close);
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  const span = high - low;
  const pad = span ? (padded ? span * 0.07 : 0) : Math.max(Math.abs(high) * 0.01, 0.01);
  const min = low - pad;
  const max = high + pad;
  const x = index => data.length === 1 ? (left + right) / 2 : left + index * (right - left) / (data.length - 1);
  const y = value => top + (max - value) / (max - min) * (bottom - top);
  const path = data.map((point, i) => `${i ? "L" : "M"}${xy(x(i))},${xy(y(point.close))}`).join(" ");
  return { min, max, x, y, path };
}

function marker(x, y, color, radius) {
  return `<circle cx="${xy(x)}" cy="${xy(y)}" r="${radius + 2}" fill="#252720"/><circle cx="${xy(x)}" cy="${xy(y)}" r="${radius}" fill="${color}"/>`;
}

function description(data, index, label) {
  const selected = data[index];
  return `${label}，${data[0].date} 至 ${data.at(-1).date}，${data.length} 个交易日${selected ? `，${selected.date} 收盘 ${fmt(selected.close)}` : ""}`;
}

export function sparkline(history, options = {}) {
  const width = dimension(options.width, 150, 16);
  const height = dimension(options.height, 40, 12);
  const data = points(history);
  if (!data.length) return svg(width, height, "暂无收盘数据", "");
  const index = selectedIndex(data, options.date ?? options.selectedDate);
  const { x, y, path } = series(data, 3, width - 3, 4, height - 4);
  const color = escape(options.color || palette.ink);
  const label = description(data, index, options.label || "收盘价走势");
  let body = `<path d="${path} L${xy(x(data.length - 1))},${height} L${xy(x(0))},${height} Z" fill="${color}" opacity=".06"/>`;
  body += `<path d="${path}" fill="none" stroke="${color}" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`;
  if (index >= 0) body += marker(x(index), y(data[index].close), palette.accent, 2);
  return svg(width, height, label, body);
}

export function detailChart(history, date, options = {}) {
  const width = dimension(options.width, 640, 180);
  const height = dimension(options.height, 300, 130);
  const data = points(history);
  if (!data.length) return svg(width, height, "暂无行情", `<text x="50%" y="50%" fill="${palette.muted}" text-anchor="middle" font-size="14">暂无行情</text>`);
  const index = selectedIndex(data, date ?? options.date ?? options.selectedDate);
  const hasVolume = data.some(point => point.volume != null);
  const label = description(data, index, options.label || (hasVolume ? "收盘价与成交量" : "收盘价"));
  const left = Math.min(width / 3, Math.max(46, Math.max(...data.map(d => fmt(d.close).length)) * 8.5 + 12));
  const right = width - 9;
  const top = 12;
  const axisY = height - 7;
  const bottom = axisY - 19;
  const priceBase = hasVolume ? bottom - (bottom - top) * 0.25 - 10 : bottom;
  const { x, y, path, min, max } = series(data, left, right, top, priceBase, true);
  const ticks = height < 175 ? 3 : 5;
  let body = "";
  for (let i = 0; i < ticks; i++) {
    const value = max - (max - min) * i / (ticks - 1);
    const pos = xy(y(value));
    body += `<path d="M${left},${pos} H${right}" stroke="${palette.grid}" stroke-width=".8" stroke-dasharray="2 5"/><text x="${left - 8}" y="${pos}" fill="${palette.muted}" font-size="14" text-anchor="end" dominant-baseline="middle">${fmt(value)}</text>`;
  }
  const color = escape(options.color || palette.ink);
  body += `<path d="${path} L${xy(x(data.length - 1))},${xy(priceBase)} L${xy(x(0))},${xy(priceBase)} Z" fill="${color}" opacity=".045"/>`;
  if (hasVolume) {
    const maximum = Math.max(...data.map(point => point.volume ?? 0));
    const barSpace = (right - left) / data.length;
    const barWidth = Math.max(0.45, Math.min(7, barSpace * 0.66));
    body += `<text x="${left - 8}" y="${bottom - 2}" text-anchor="end" fill="${palette.muted}" font-size="14">量</text>`;
    data.forEach((point, i) => {
      if (!maximum || !point.volume) return;
      const h = point.volume / maximum * (bottom - priceBase - 10);
      body += `<rect x="${xy(x(i) - barWidth / 2)}" y="${xy(bottom - h)}" width="${xy(barWidth)}" height="${xy(h)}" fill="${i === index ? palette.accent : palette.volume}"/>`;
    });
  }
  body += `<path d="${path}" fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
  if (index >= 0) {
    const sx = xy(x(index));
    body += `<path d="M${sx},${top} V${bottom}" stroke="${palette.accent}" stroke-width=".8" stroke-dasharray="3 5" opacity=".5"/>`;
    body += marker(x(index), y(data[index].close), palette.accent, 3);
  }
  const count = Math.min(data.length, Math.max(2, Math.min(5, Math.floor((right - left) / 62))));
  for (let i = 0; i < count; i++) {
    const slot = count === 1 ? 0 : Math.round(i * (data.length - 1) / (count - 1));
    const anchor = count === 1 ? "middle" : i === 0 ? "start" : i === count - 1 ? "end" : "middle";
    body += `<text x="${xy(x(slot))}" y="${axisY}" text-anchor="${anchor}" fill="${palette.muted}" font-size="14">${escape(data[slot].date.slice(5))}</text>`;
  }
  return svg(width, height, label, body);
}
