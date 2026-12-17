import express from "express";
import { rateLimit } from "express-rate-limit";
import Holding from "../model/HoldingModel.js";
import Order from "../model/OrderModel.js";
import { requireAuth } from "../middleware/auth.js";
import { placeOrder, TradeError } from "../services/trading.js";
import { getQuotes } from "../services/market.js";

const router = express.Router();
router.use(requireAuth);

const orderLimiter = rateLimit({
  windowMs: 60_000,
  limit: 60,
  skip: () => process.env.NODE_ENV === "test",
  message: { message: "Too many orders, slow down" },
});

const r2 = (n) => Math.round(n * 100) / 100;

router.get("/holdings", async (req, res) => {
  const holdings = await Holding.find({ userId: req.userId, qty: { $gt: 0 } }).sort("symbol");
  const q = await getQuotes(holdings.map((h) => h.symbol));
  res.json(
    holdings.map((h) => {
      const quote = q[h.symbol];
      const price = quote?.price ?? h.avg;
      const invested = h.qty * h.avg;
      const current = h.qty * price;
      return {
        symbol: h.symbol, name: h.name, qty: h.qty, avg: r2(h.avg),
        price, prevClose: quote?.prevClose ?? price,
        invested: r2(invested), current: r2(current), pnl: r2(current - invested),
        pnlPct: invested ? r2(((current - invested) / invested) * 100) : 0,
        dayChangePct: quote?.changePct ?? 0, source: quote?.source,
      };
    })
  );
});

router.get("/orders", async (req, res) => {
  res.json(await Order.find({ userId: req.userId }).sort({ createdAt: -1 }).limit(200));
});

// Today's activity grouped by instrument (IST day)
router.get("/positions", async (req, res) => {
  const istNow = new Date(Date.now() + 5.5 * 3600e3);
  const startUtc = new Date(
    Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate()) - 5.5 * 3600e3
  );
  const orders = await Order.find({
    userId: req.userId, status: "EXECUTED", createdAt: { $gte: startUtc },
  });
  const map = new Map();
  for (const o of orders) {
    const p = map.get(o.symbol) || { symbol: o.symbol, name: o.name, buyQty: 0, buyVal: 0, sellQty: 0, sellVal: 0 };
    if (o.mode === "BUY") { p.buyQty += o.qty; p.buyVal += o.amount; }
    else { p.sellQty += o.qty; p.sellVal += o.amount; }
    map.set(o.symbol, p);
  }
  const symbols = [...map.keys()];
  const q = await getQuotes(symbols);
  res.json(
    symbols.map((s) => {
      const p = map.get(s);
      const buyAvg = p.buyQty ? p.buyVal / p.buyQty : 0;
      const sellAvg = p.sellQty ? p.sellVal / p.sellQty : 0;
      const net = p.buyQty - p.sellQty;
      const price = q[s]?.price ?? buyAvg;
      const closed = Math.min(p.buyQty, p.sellQty);
      const realized = closed * (sellAvg - buyAvg);
      const unrealized = net > 0 ? net * (price - buyAvg) : net < 0 ? -net * (sellAvg - price) : 0;
      return {
        product: "CNC", symbol: s, name: p.name, buyQty: p.buyQty, sellQty: p.sellQty,
        netQty: net, buyAvg: r2(buyAvg), sellAvg: r2(sellAvg), price,
        pnl: r2(realized + unrealized), dayChangePct: q[s]?.changePct ?? 0,
      };
    })
  );
});

router.post("/orders", orderLimiter, async (req, res) => {
  try {
    const { symbol, qty, mode } = req.body || {};
    res.status(201).json(await placeOrder({ userId: req.userId, symbol, qty, mode }));
  } catch (err) {
    if (err instanceof TradeError) return res.status(err.status).json({ message: err.message });
    console.error("Order error:", err);
    res.status(500).json({ message: "Could not place the order" });
  }
});

export default router;
