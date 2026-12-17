// Tradable universe. `base` is only used by the SIMULATED fallback feed
// (rough sample prices so the app still works offline / if the live feed is down).
export const STOCKS = [
  { symbol: "RELIANCE", name: "Reliance Industries", base: 1400 },
  { symbol: "TCS", name: "Tata Consultancy Services", base: 3200 },
  { symbol: "HDFCBANK", name: "HDFC Bank", base: 1000 },
  { symbol: "INFY", name: "Infosys", base: 1500 },
  { symbol: "ICICIBANK", name: "ICICI Bank", base: 1350 },
  { symbol: "HINDUNILVR", name: "Hindustan Unilever", base: 2400 },
  { symbol: "ITC", name: "ITC", base: 420 },
  { symbol: "SBIN", name: "State Bank of India", base: 820 },
  { symbol: "BHARTIARTL", name: "Bharti Airtel", base: 1900 },
  { symbol: "KOTAKBANK", name: "Kotak Mahindra Bank", base: 2000 },
  { symbol: "LT", name: "Larsen & Toubro", base: 3600 },
  { symbol: "AXISBANK", name: "Axis Bank", base: 1100 },
  { symbol: "WIPRO", name: "Wipro", base: 260 },
  { symbol: "M&M", name: "Mahindra & Mahindra", base: 3100 },
  { symbol: "MARUTI", name: "Maruti Suzuki", base: 12500 },
  { symbol: "SUNPHARMA", name: "Sun Pharmaceutical", base: 1700 },
  { symbol: "TATAMOTORS", name: "Tata Motors", base: 700 },
  { symbol: "TATASTEEL", name: "Tata Steel", base: 160 },
  { symbol: "TATAPOWER", name: "Tata Power", base: 390 },
  { symbol: "ONGC", name: "Oil & Natural Gas Corp", base: 250 },
  { symbol: "NTPC", name: "NTPC", base: 340 },
  { symbol: "POWERGRID", name: "Power Grid Corp", base: 300 },
  { symbol: "ASIANPAINT", name: "Asian Paints", base: 2400 },
  { symbol: "BAJFINANCE", name: "Bajaj Finance", base: 950 },
  { symbol: "HCLTECH", name: "HCL Technologies", base: 1500 },
  { symbol: "TITAN", name: "Titan Company", base: 3500 },
  { symbol: "ADANIENT", name: "Adani Enterprises", base: 2400 },
  { symbol: "COALINDIA", name: "Coal India", base: 390 },
  { symbol: "JSWSTEEL", name: "JSW Steel", base: 1050 },
  { symbol: "ULTRACEMCO", name: "UltraTech Cement", base: 11500 },
];

export const INDICES = [
  { symbol: "NIFTY 50", name: "NIFTY 50", yahoo: "^NSEI", base: 25000 },
  { symbol: "SENSEX", name: "SENSEX", yahoo: "^BSESN", base: 82000 },
];

const bySymbol = new Map([...STOCKS, ...INDICES].map((s) => [s.symbol, s]));

export const getInstrument = (symbol) => bySymbol.get(symbol);
export const isTradable = (symbol) => STOCKS.some((s) => s.symbol === symbol);
export const yahooTicker = (symbol) =>
  getInstrument(symbol)?.yahoo || `${symbol}.NS`;

export const DEFAULT_WATCHLIST = [
  "RELIANCE", "TCS", "HDFCBANK", "INFY", "ITC", "SBIN", "WIPRO", "M&M",
];
