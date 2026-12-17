import express from "express";
import { requireAuth } from "../middleware/auth.js";
import {
  getQuotes, getHistory, addStreamClient, VALID_RANGES,
} from "../services/market.js";
import { STOCKS, INDICES, getInstrument } from "../config/stocks.js";

const router = express.Router();
router.use(requireAuth);

const parseSymbols = (raw) =>
  String(raw || "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => getInstrument(s))
    .slice(0, 60);

// search the tradable universe:  /api/market/stocks?q=inf
router.get("/stocks", (req, res) => {
  const q = String(req.query.q || "").toLowerCase();
  const list = STOCKS.filter(
    (s) => !q || s.symbol.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)
  ).map(({ symbol, name }) => ({ symbol, name }));
  res.json(list);
});

// snapshot: /api/market/quotes?symbols=TCS,INFY
router.get("/quotes", async (req, res) => {
  const symbols = parseSymbols(req.query.symbols);
  res.json(await getQuotes(symbols));
});

router.get("/indices", async (req, res) => {
  res.json(await getQuotes(INDICES.map((i) => i.symbol)));
});

// chart data: /api/market/history/TCS?range=1M
router.get("/history/:symbol", async (req, res) => {
  const range = String(req.query.range || "1M").toUpperCase();
  if (!VALID_RANGES.includes(range))
    return res.status(400).json({ message: `range must be one of ${VALID_RANGES.join(", ")}` });
  const data = await getHistory(req.params.symbol, range);
  if (!data) return res.status(404).json({ message: "Unknown instrument" });
  res.json(data);
});

// live stream (Server-Sent Events): /api/market/stream?symbols=TCS,INFY
router.get("/stream", (req, res) => {
  const symbols = parseSymbols(req.query.symbols);
  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders();
  res.write("retry: 3000\n\n");
  const remove = addStreamClient(res, symbols);
  const hb = setInterval(() => res.write(": ping\n\n"), 20_000);
  req.on("close", () => {
    clearInterval(hb);
    remove();
  });
});

export default router;
