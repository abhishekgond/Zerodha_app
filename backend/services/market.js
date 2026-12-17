import { STOCKS, INDICES, getInstrument, yahooTicker } from "../config/stocks.js";

/**
 * Market data service.
 *  - provider "yahoo": live quotes + history from Yahoo Finance's public chart
 *    endpoint (unofficial, free, NSE data may be delayed ~15 min).
 *  - If live fetching fails (offline, blocked, rate limited) it falls back to a
 *    SIMULATED random-walk feed for that symbol and tags it source:"simulated".
 *  - MARKET_PROVIDER=simulated forces the simulated feed.
 */
const PROVIDER = () => (process.env.MARKET_PROVIDER || "yahoo").toLowerCase();
const LIVE_REFRESH_MS = Number(process.env.LIVE_REFRESH_MS || 10_000);
const TICK_MS = Number(process.env.TICK_MS || 2_000);
const BACKOFF_MS = 60_000;
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

const round2 = (n) => Math.round(n * 100) / 100;

/** symbol -> quote */
const quotes = new Map();
/** symbol -> { lastLive, failures, backoffUntil } */
const meta = new Map();
/** symbol -> expiry timestamp (symbols somebody is watching) */
const active = new Map();
const historyCache = new Map();

let fetchImpl = (...a) => fetch(...a);
export const _setFetch = (f) => (fetchImpl = f); // for tests

// ---------------------------------------------------------------- parsing
export function parseChart(json) {
  const r = json?.chart?.result?.[0];
  if (!r?.meta) throw new Error(json?.chart?.error?.description || "No data");
  const m = r.meta;
  const q = r.indicators?.quote?.[0] || {};
  const price = m.regularMarketPrice;
  const prevClose = m.chartPreviousClose ?? m.previousClose;
  if (typeof price !== "number") throw new Error("No price");
  return {
    price: round2(price),
    prevClose: round2(prevClose ?? price),
    open: m.regularMarketOpen ?? q.open?.find((x) => x != null) ?? null,
    high: m.regularMarketDayHigh ?? null,
    low: m.regularMarketDayLow ?? null,
    volume: m.regularMarketVolume ?? null,
    time: (m.regularMarketTime ?? Math.floor(Date.now() / 1000)) * 1000,
    candles: (r.timestamp || [])
      .map((t, i) => ({
        t: t * 1000,
        o: q.open?.[i],
        h: q.high?.[i],
        l: q.low?.[i],
        c: q.close?.[i],
        v: q.volume?.[i],
      }))
      .filter((c) => c.c != null),
  };
}

async function fetchChart(symbol, range, interval) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    yahooTicker(symbol)
  )}?range=${range}&interval=${interval}`;
  const res = await fetchImpl(url, {
    headers: { "User-Agent": UA, Accept: "application/json" },
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) throw new Error(`Yahoo HTTP ${res.status}`);
  return parseChart(await res.json());
}

// ------------------------------------------------------------- simulation
function seedQuote(symbol) {
  const inst = getInstrument(symbol);
  if (!inst) return null;
  const base = inst.base;
  // deterministic-ish small offset so the day isn't flat
  const price = round2(base * (1 + (hash(symbol) % 200 - 100) / 10000));
  return {
    symbol,
    name: inst.name,
    price,
    prevClose: round2(base),
    open: price,
    high: price,
    low: price,
    volume: 0,
    time: Date.now(),
    source: "simulated",
  };
}

function hash(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

function stepSimulated(q) {
  const drift = (Math.random() - 0.5) * 0.0016; // +-0.08% per tick
  const price = round2(Math.max(0.05, q.price * (1 + drift)));
  q.price = price;
  q.high = Math.max(q.high ?? price, price);
  q.low = Math.min(q.low ?? price, price);
  q.volume = (q.volume || 0) + Math.floor(Math.random() * 500);
  q.time = Date.now();
}

function withChange(q) {
  const change = round2(q.price - q.prevClose);
  return {
    ...q,
    change,
    changePct: q.prevClose ? round2((change / q.prevClose) * 100) : 0,
  };
}

// ---------------------------------------------------------------- refresh
async function refreshLive(symbol) {
  const m = meta.get(symbol) || { failures: 0, backoffUntil: 0, lastLive: 0 };
  meta.set(symbol, m);
  try {
    const d = await fetchChart(symbol, "1d", "5m");
    const inst = getInstrument(symbol);
    quotes.set(symbol, {
      symbol,
      name: inst?.name || symbol,
      price: d.price,
      prevClose: d.prevClose,
      open: d.open,
      high: d.high,
      low: d.low,
      volume: d.volume,
      time: d.time,
      source: "live",
    });
    m.failures = 0;
    m.lastLive = Date.now();
  } catch (err) {
    m.failures += 1;
    if (m.failures >= 2) m.backoffUntil = Date.now() + BACKOFF_MS;
    const q = quotes.get(symbol) || seedQuote(symbol);
    if (q) {
      q.source = "simulated";
      quotes.set(symbol, q);
    }
  }
}

function ensureQuote(symbol) {
  if (!quotes.has(symbol)) {
    const q = seedQuote(symbol);
    if (q) quotes.set(symbol, q);
  }
  return quotes.get(symbol);
}

async function tick() {
  const now = Date.now();
  const symbols = [...active.entries()].filter(([, exp]) => exp > now).map(([s]) => s);
  for (const [s, exp] of active) if (exp <= now) active.delete(s);

  const due = [];
  for (const symbol of symbols) {
    const q = ensureQuote(symbol);
    if (!q) continue;
    const m = meta.get(symbol) || { failures: 0, backoffUntil: 0, lastLive: 0 };
    if (
      PROVIDER() === "yahoo" &&
      now >= m.backoffUntil &&
      now - m.lastLive >= LIVE_REFRESH_MS
    ) {
      due.push(symbol);
    } else if (q.source === "simulated" || PROVIDER() !== "yahoo") {
      q.source = "simulated";
      stepSimulated(q);
    }
  }
  // limited concurrency
  for (let i = 0; i < due.length; i += 5) {
    await Promise.all(due.slice(i, i + 5).map(refreshLive));
  }
  return symbols;
}

// ------------------------------------------------------------------ public
export function watchSymbols(symbols, ttlMs = 60_000) {
  const exp = Date.now() + ttlMs;
  for (const s of symbols) if (getInstrument(s)) active.set(s, exp);
}

export async function getQuote(symbol) {
  if (!getInstrument(symbol)) return null;
  watchSymbols([symbol]);
  const m = meta.get(symbol);
  const stale = !m || Date.now() - m.lastLive > LIVE_REFRESH_MS;
  if (
    PROVIDER() === "yahoo" &&
    stale &&
    !(m && Date.now() < m.backoffUntil)
  ) {
    await refreshLive(symbol);
  }
  return withChange(ensureQuote(symbol));
}

export async function getQuotes(symbols) {
  const out = {};
  await Promise.all(
    symbols.map(async (s) => {
      const q = await getQuote(s);
      if (q) out[s] = q;
    })
  );
  return out;
}

export function snapshot(symbols) {
  const out = {};
  for (const s of symbols) {
    const q = quotes.get(s);
    if (q) out[s] = withChange(q);
  }
  return out;
}

const RANGES = {
  "1D": ["1d", "5m"],
  "5D": ["5d", "15m"],
  "1M": ["1mo", "1d"],
  "6M": ["6mo", "1d"],
  "1Y": ["1y", "1d"],
  "5Y": ["5y", "1wk"],
};
export const VALID_RANGES = Object.keys(RANGES);

function syntheticHistory(symbol, range, endPrice) {
  const pts = { "1D": 75, "5D": 130, "1M": 22, "6M": 125, "1Y": 250, "5Y": 260 }[range];
  const stepMs = { "1D": 300e3, "5D": 900e3, "1M": 864e5, "6M": 864e5, "1Y": 864e5, "5Y": 6048e5 }[range];
  let seed = hash(symbol + range) || 1;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  // walk backwards from the current price
  const closes = [endPrice];
  for (let i = 1; i < pts; i++) {
    const prev = closes[0];
    closes.unshift(round2(Math.max(0.05, prev * (1 + (rnd() - 0.5) * 0.02))));
  }
  const now = Date.now();
  return closes.map((c, i) => {
    const o = i ? closes[i - 1] : c;
    return {
      t: now - (pts - 1 - i) * stepMs,
      o,
      h: round2(Math.max(o, c) * 1.002),
      l: round2(Math.min(o, c) * 0.998),
      c,
      v: Math.floor(rnd() * 100000),
    };
  });
}

export async function getHistory(symbol, range = "1M") {
  if (!getInstrument(symbol)) return null;
  if (!RANGES[range]) range = "1M";
  const key = `${symbol}|${range}`;
  const hit = historyCache.get(key);
  if (hit && Date.now() - hit.at < 60_000) return hit.data;

  let data;
  const m = meta.get(symbol);
  const canTry = PROVIDER() === "yahoo" && !(m && Date.now() < m.backoffUntil);
  if (canTry) {
    try {
      const d = await fetchChart(symbol, ...RANGES[range]);
      data = { symbol, range, source: "live", candles: d.candles };
    } catch {
      /* fall through to simulated */
    }
  }
  if (!data) {
    const q = ensureQuote(symbol);
    data = { symbol, range, source: "simulated", candles: syntheticHistory(symbol, range, q.price) };
  }
  historyCache.set(key, { at: Date.now(), data });
  return data;
}

// -------------------------------------------------------------- SSE hub
const clients = new Set();
let timer = null;

export function addStreamClient(res, symbols) {
  const client = { res, symbols: new Set(symbols) };
  clients.add(client);
  watchSymbols(symbols, 30_000);
  start();
  // prime the cache first so the very first event already carries prices
  getQuotes([...client.symbols])
    .catch(() => {})
    .then(() => clients.has(client) && send(client));
  return () => {
    clients.delete(client);
    if (!clients.size) stop();
  };
}

function send(client) {
  const data = snapshot([...client.symbols]);
  client.res.write(`event: quotes\ndata: ${JSON.stringify(data)}\n\n`);
}

function start() {
  if (timer) return;
  timer = setInterval(async () => {
    for (const c of clients) watchSymbols([...c.symbols], 30_000);
    await tick().catch(() => {});
    for (const c of clients) send(c);
  }, TICK_MS);
}
function stop() {
  clearInterval(timer);
  timer = null;
}

export function _reset() {
  quotes.clear();
  meta.clear();
  active.clear();
  historyCache.clear();
  stop();
}
export { STOCKS, INDICES };
