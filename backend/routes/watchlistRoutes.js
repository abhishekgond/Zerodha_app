import express from "express";
import Watchlist from "../model/WatchlistModel.js";
import { requireAuth } from "../middleware/auth.js";
import { DEFAULT_WATCHLIST, isTradable } from "../config/stocks.js";

const router = express.Router();
router.use(requireAuth);

async function load(userId) {
  return Watchlist.findOneAndUpdate(
    { userId },
    { $setOnInsert: { symbols: DEFAULT_WATCHLIST } },
    { upsert: true, new: true }
  );
}

router.get("/", async (req, res) => res.json((await load(req.userId)).symbols));

router.post("/", async (req, res) => {
  const symbol = String(req.body?.symbol || "");
  if (!isTradable(symbol)) return res.status(400).json({ message: "Unknown instrument" });
  await load(req.userId);
  const w = await Watchlist.findOneAndUpdate(
    { userId: req.userId },
    { $addToSet: { symbols: symbol } },
    { new: true }
  );
  res.status(201).json(w.symbols);
});

router.delete("/:symbol", async (req, res) => {
  await load(req.userId);
  const w = await Watchlist.findOneAndUpdate(
    { userId: req.userId },
    { $pull: { symbols: req.params.symbol } },
    { new: true }
  );
  res.json(w.symbols);
});

export default router;
