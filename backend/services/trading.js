import User from "../model/UserModel.js";
import Holding from "../model/HoldingModel.js";
import Order from "../model/OrderModel.js";
import Transaction from "../model/TransactionModel.js";
import { getQuote } from "./market.js";
import { getInstrument, isTradable } from "../config/stocks.js";
import { toPaise, toRupees } from "./money.js";

export class TradeError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

// NSE equity hours: Mon-Fri 09:15-15:30 IST
export function isMarketOpen(date = new Date()) {
  const ist = new Date(date.getTime() + 5.5 * 3600 * 1000);
  const day = ist.getUTCDay();
  const mins = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  return day >= 1 && day <= 5 && mins >= 9 * 60 + 15 && mins <= 15 * 60 + 30;
}

async function reject(userId, inst, mode, qty, price, source, reason) {
  await Order.create({
    userId, symbol: inst.symbol, name: inst.name, mode, qty,
    price: price ?? 0, amount: toRupees(toPaise((price ?? 0) * qty)),
    status: "REJECTED", reason, priceSource: source,
  });
  throw new TradeError(reason);
}

/**
 * Place a MARKET order at the current quote.
 * Money / shares are moved with conditional atomic updates, so two parallel
 * orders can never overspend the wallet or sell shares that are not there.
 */
export async function placeOrder({ userId, symbol, qty, mode }) {
  qty = Number(qty);
  mode = String(mode || "").toUpperCase();

  if (!isTradable(symbol)) throw new TradeError("Unknown instrument");
  if (!Number.isInteger(qty) || qty < 1 || qty > 100000)
    throw new TradeError("Quantity must be a whole number between 1 and 100000");
  if (!["BUY", "SELL"].includes(mode)) throw new TradeError("mode must be BUY or SELL");
  if (process.env.ENFORCE_MARKET_HOURS === "true" && !isMarketOpen())
    throw new TradeError("Market is closed (NSE hours: Mon-Fri 09:15-15:30 IST)");

  const inst = getInstrument(symbol);
  const quote = await getQuote(symbol);
  const price = quote.price;
  const amountPaise = toPaise(price * qty);

  if (mode === "BUY") {
    // 1) debit wallet only if enough balance
    const user = await User.findOneAndUpdate(
      { _id: userId, balancePaise: { $gte: amountPaise } },
      { $inc: { balancePaise: -amountPaise } },
      { new: true }
    );
    if (!user)
      return reject(userId, inst, mode, qty, price, quote.source,
        `Insufficient funds. Required ₹${toRupees(amountPaise).toFixed(2)}`);

    // 2) add to holding with weighted average cost
    try {
      await Holding.findOneAndUpdate(
        { userId, symbol },
        [
          {
            $set: {
              name: inst.name,
              avg: {
                $divide: [
                  { $add: [{ $multiply: [{ $ifNull: ["$qty", 0] }, { $ifNull: ["$avg", 0] }] }, price * qty] },
                  { $add: [{ $ifNull: ["$qty", 0] }, qty] },
                ],
              },
              qty: { $add: [{ $ifNull: ["$qty", 0] }, qty] },
            },
          },
        ],
        { upsert: true }
      );
    } catch (err) {
      // roll the money back if the holding could not be updated
      await User.updateOne({ _id: userId }, { $inc: { balancePaise: amountPaise } });
      throw err;
    }

    const order = await Order.create({
      userId, symbol, name: inst.name, mode, qty, price,
      amount: toRupees(amountPaise), status: "EXECUTED", priceSource: quote.source,
    });
    await Transaction.create({
      userId, type: "BUY", amountPaise: -amountPaise, balanceAfterPaise: user.balancePaise,
      note: `Bought ${qty} ${symbol} @ ₹${price}`,
    });
    return { order, balance: toRupees(user.balancePaise) };
  }

  // SELL: take shares only if the user owns enough
  const before = await Holding.findOneAndUpdate(
    { userId, symbol, qty: { $gte: qty } },
    { $inc: { qty: -qty } },
    { new: false }
  );
  if (!before) {
    const h = await Holding.findOne({ userId, symbol });
    return reject(userId, inst, mode, qty, price, quote.source,
      `You only hold ${h?.qty ?? 0} share(s) of ${symbol}`);
  }
  await Holding.deleteOne({ userId, symbol, qty: 0 });

  const user = await User.findOneAndUpdate(
    { _id: userId },
    { $inc: { balancePaise: amountPaise } },
    { new: true }
  );
  const realizedPnl = Math.round((price - before.avg) * qty * 100) / 100;
  const order = await Order.create({
    userId, symbol, name: inst.name, mode, qty, price,
    amount: toRupees(amountPaise), status: "EXECUTED", realizedPnl, priceSource: quote.source,
  });
  await Transaction.create({
    userId, type: "SELL", amountPaise, balanceAfterPaise: user.balancePaise,
    note: `Sold ${qty} ${symbol} @ ₹${price}`,
  });
  return { order, balance: toRupees(user.balancePaise) };
}
