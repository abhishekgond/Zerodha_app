import mongoose from "mongoose";

const schema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    symbol: { type: String, required: true },
    name: String,
    mode: { type: String, enum: ["BUY", "SELL"], required: true },
    qty: { type: Number, required: true, min: 1 },
    price: { type: Number, required: true, min: 0 }, // executed price (rupees)
    amount: { type: Number, required: true }, // qty * price
    status: { type: String, enum: ["EXECUTED", "REJECTED"], required: true },
    reason: String, // why it was rejected
    realizedPnl: Number, // SELL only
    priceSource: { type: String, enum: ["live", "simulated"] },
  },
  { timestamps: true }
);

export default mongoose.model("Order", schema);
