import mongoose from "mongoose";

const schema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    symbol: { type: String, required: true },
    name: String,
    qty: { type: Number, required: true, min: 0 },
    avg: { type: Number, required: true, min: 0 }, // average buy price (rupees)
  },
  { timestamps: true }
);
schema.index({ userId: 1, symbol: 1 }, { unique: true });

export default mongoose.model("Holding", schema);
