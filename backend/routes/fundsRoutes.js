import express from "express";
import { rateLimit } from "express-rate-limit";
import User from "../model/UserModel.js";
import Transaction from "../model/TransactionModel.js";
import { requireAuth } from "../middleware/auth.js";
import { toPaise, toRupees } from "../services/money.js";
import {
  paymentMode, createRazorpayOrder, verifyPaymentSignature, verifyWebhookSignature,
} from "../services/payments.js";

const MIN_RUPEES = 1;
const MAX_RUPEES = 100000;

const limiter = rateLimit({
  windowMs: 60_000, limit: 30, skip: () => process.env.NODE_ENV === "test",
  message: { message: "Too many requests" },
});

const router = express.Router();

// Credit a PENDING deposit exactly once (PENDING -> SUCCESS is atomic)
export async function creditDeposit(filter, paymentId) {
  const txn = await Transaction.findOneAndUpdate(
    { ...filter, type: "DEPOSIT", status: "PENDING" },
    { $set: { status: "SUCCESS", gatewayPaymentId: paymentId } },
    { new: true }
  );
  if (!txn) return null; // already processed (or not found)
  const user = await User.findOneAndUpdate(
    { _id: txn.userId },
    { $inc: { balancePaise: txn.amountPaise } },
    { new: true }
  );
  txn.balanceAfterPaise = user.balancePaise;
  await txn.save();
  return { txn, balance: toRupees(user.balancePaise) };
}

// ---- Razorpay webhook (no cookie auth; verified by signature on the RAW body)
export async function razorpayWebhook(req, res) {
  const raw = req.body; // Buffer (express.raw)
  if (!verifyWebhookSignature(raw, req.get("X-Razorpay-Signature") || ""))
    return res.status(400).json({ message: "Bad signature" });
  try {
    const event = JSON.parse(raw.toString("utf8"));
    if (event.event === "payment.captured") {
      const p = event.payload?.payment?.entity;
      const txn = await Transaction.findOne({ gatewayOrderId: p?.order_id, status: "PENDING" });
      if (txn && p.amount === txn.amountPaise) await creditDeposit({ _id: txn._id }, p.id);
    }
    res.json({ ok: true });
  } catch {
    res.status(400).json({ message: "Bad payload" });
  }
}

router.use(requireAuth);

router.get("/", async (req, res) => {
  const user = await User.findById(req.userId).select("balancePaise");
  const txns = await Transaction.find({ userId: req.userId, status: { $ne: "PENDING" } })
    .sort({ createdAt: -1 }).limit(50);
  res.json({
    balance: toRupees(user.balancePaise),
    paymentMode: paymentMode(),
    transactions: txns.map((t) => ({
      id: t._id, type: t.type, status: t.status, amount: toRupees(t.amountPaise),
      balanceAfter: t.balanceAfterPaise == null ? null : toRupees(t.balanceAfterPaise),
      note: t.note, gateway: t.gateway, createdAt: t.createdAt,
    })),
  });
});

// Step 1: create an order (server decides the amount) for Razorpay Checkout
router.post("/deposit/order", limiter, async (req, res) => {
  const amount = Number(req.body?.amount);
  if (!Number.isFinite(amount) || amount < MIN_RUPEES || amount > MAX_RUPEES)
    return res.status(400).json({ message: `Amount must be between ₹${MIN_RUPEES} and ₹${MAX_RUPEES}` });
  const amountPaise = toPaise(amount);
  const mode = paymentMode();
  if (mode === "disabled")
    return res.status(503).json({ message: "Payments are not configured on this server" });

  try {
    let gatewayOrderId;
    if (mode === "razorpay") {
      const order = await createRazorpayOrder({
        amountPaise, receipt: `u${req.userId}_${Date.now()}`.slice(0, 40),
      });
      gatewayOrderId = order.id;
    } else {
      gatewayOrderId = `mock_order_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    }
    await Transaction.create({
      userId: req.userId, type: "DEPOSIT", status: "PENDING", amountPaise,
      gateway: mode, gatewayOrderId, note: "Funds added",
    });
    res.status(201).json({
      mode, orderId: gatewayOrderId, amount: amountPaise, currency: "INR",
      keyId: mode === "razorpay" ? process.env.RAZORPAY_KEY_ID : undefined,
    });
  } catch (err) {
    console.error("Create order error:", err.message);
    res.status(502).json({ message: "Could not start the payment. Try again." });
  }
});

// Step 2: verify the payment the browser reports, then credit the wallet
router.post("/deposit/verify", limiter, async (req, res) => {
  const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: sig } =
    req.body || {};
  if (!orderId || !paymentId) return res.status(400).json({ message: "Missing payment details" });

  // the order must belong to THIS user and still be pending
  const txn = await Transaction.findOne({
    userId: req.userId, gatewayOrderId: orderId, type: "DEPOSIT",
  });
  if (!txn) return res.status(404).json({ message: "Payment order not found" });
  if (txn.status === "SUCCESS") {
    const u = await User.findById(req.userId);
    return res.json({ message: "Already credited", balance: toRupees(u.balancePaise) });
  }

  const mode = paymentMode();
  const ok =
    txn.gateway === "razorpay"
      ? mode === "razorpay" && verifyPaymentSignature(orderId, paymentId, sig)
      : txn.gateway === "mock" && mode === "mock" && String(paymentId).startsWith("mock_pay_");
  if (!ok) {
    await Transaction.updateOne({ _id: txn._id, status: "PENDING" }, { status: "FAILED" });
    return res.status(400).json({ message: "Payment verification failed" });
  }
  const done = await creditDeposit({ _id: txn._id }, paymentId);
  const u = await User.findById(req.userId);
  res.json({ message: "Funds added", balance: done ? done.balance : toRupees(u.balancePaise) });
});

// Withdraw (simulated payout: real bank payouts need RazorpayX + verified bank account)
router.post("/withdraw", limiter, async (req, res) => {
  const amount = Number(req.body?.amount);
  if (!Number.isFinite(amount) || amount < MIN_RUPEES)
    return res.status(400).json({ message: "Enter a valid amount" });
  const amountPaise = toPaise(amount);
  const user = await User.findOneAndUpdate(
    { _id: req.userId, balancePaise: { $gte: amountPaise } },
    { $inc: { balancePaise: -amountPaise } },
    { new: true }
  );
  if (!user) return res.status(400).json({ message: "Insufficient funds" });
  await Transaction.create({
    userId: req.userId, type: "WITHDRAW", status: "SUCCESS", amountPaise: -amountPaise,
    balanceAfterPaise: user.balancePaise, note: "Withdrawal (simulated payout)",
  });
  res.json({ message: "Withdrawal recorded", balance: toRupees(user.balancePaise) });
});

export default router;
