import mongoose from "mongoose";

// Wallet ledger: every rupee in/out of the wallet is recorded here.
const schema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    type: { type: String, enum: ["DEPOSIT", "WITHDRAW", "BUY", "SELL"], required: true },
    status: { type: String, enum: ["PENDING", "SUCCESS", "FAILED"], default: "SUCCESS" },
    amountPaise: { type: Number, required: true },
    balanceAfterPaise: Number,
    note: String,
    // payment gateway fields
    gateway: { type: String, enum: ["razorpay", "mock"] },
    gatewayOrderId: { type: String, index: true, sparse: true },
    gatewayPaymentId: String,
  },
  { timestamps: true }
);

export default mongoose.model("Transaction", schema);
