import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import authRoutes from "./routes/authRoutes.js";
import marketRoutes from "./routes/marketRoutes.js";
import tradeRoutes from "./routes/tradeRoutes.js";
import fundsRoutes, { razorpayWebhook } from "./routes/fundsRoutes.js";
import watchlistRoutes from "./routes/watchlistRoutes.js";

export function createApp() {
  const origins = (process.env.CLIENT_ORIGINS || "http://localhost:5173,http://localhost:5174")
    .split(",").map((o) => o.trim());

  const app = express();
  app.use(helmet());
  app.use(cors({ origin: origins, methods: ["GET", "POST", "PUT", "DELETE"], credentials: true }));

  // Webhook needs the RAW body to verify the signature -> before express.json()
  app.post("/api/funds/razorpay/webhook", express.raw({ type: "application/json" }), razorpayWebhook);

  app.use(express.json());
  app.use(cookieParser());

  app.get("/health", (req, res) => res.json({ ok: true }));
  app.use("/api", authRoutes); // signup, login, logout, me
  app.use("/api/market", marketRoutes);
  app.use("/api/funds", fundsRoutes);
  app.use("/api/watchlist", watchlistRoutes);
  app.use("/api", tradeRoutes); // holdings, orders, positions

  app.use((req, res) => res.status(404).json({ message: "Not found" }));
  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  });
  return app;
}
