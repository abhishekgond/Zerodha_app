// npm run seed
// Creates (or resets) a DEMO account with funds and a few holdings:
//   email: demo@zerodha.test   password: Demo@1234
import dotenv from "dotenv";
import mongoose from "mongoose";
import User from "../model/UserModel.js";
import Holding from "../model/HoldingModel.js";
import Order from "../model/OrderModel.js";
import Transaction from "../model/TransactionModel.js";
import Watchlist from "../model/WatchlistModel.js";
import { getInstrument } from "../config/stocks.js";

dotenv.config();

const EMAIL = "demo@zerodha.test";
const PASSWORD = "Demo@1234";
const FUNDS = 100000;
const HOLDINGS = [
  ["RELIANCE", 5, 0.97],
  ["TCS", 2, 1.04],
  ["INFY", 8, 0.93],
  ["ITC", 25, 1.02],
  ["HDFCBANK", 6, 0.99],
]; // [symbol, qty, avg as a fraction of the sample base price]

await mongoose.connect(process.env.MONGO_URL);

await User.deleteOne({ email: EMAIL });
const user = await User.create({
  email: EMAIL, username: "demo", password: PASSWORD, balancePaise: FUNDS * 100,
});
await Promise.all([
  Holding.deleteMany({ userId: user._id }),
  Order.deleteMany({ userId: user._id }),
  Transaction.deleteMany({ userId: user._id }),
  Watchlist.deleteMany({ userId: user._id }),
]);
await Holding.insertMany(
  HOLDINGS.map(([symbol, qty, f]) => {
    const inst = getInstrument(symbol);
    return { userId: user._id, symbol, name: inst.name, qty, avg: Math.round(inst.base * f * 100) / 100 };
  })
);
await Transaction.create({
  userId: user._id, type: "DEPOSIT", status: "SUCCESS", amountPaise: FUNDS * 100,
  balanceAfterPaise: FUNDS * 100, note: "Demo funds", gateway: "mock",
});

console.log(`Demo account ready ->  ${EMAIL}  /  ${PASSWORD}  (funds ₹${FUNDS.toLocaleString("en-IN")})`);
await mongoose.disconnect();
