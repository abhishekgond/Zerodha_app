import dotenv from "dotenv";
import mongoose from "mongoose";
import { createApp } from "./app.js";
import dns from "node:dns";

dns.setServers(["8.8.8.8", "1.1.1.1"]);

dotenv.config();

const PORT = process.env.PORT || 3002;
for (const key of ["MONGO_URL", "JWT_SECRET"]) {
  if (!process.env[key]) {
    console.error(
      `${key} is missing. Copy .env.example to .env and fill it in.`,
    );
    process.exit(1);
  }
}

mongoose
  .connect(process.env.MONGO_URL)
  .then(() => {
    createApp().listen(PORT, () => {
      console.log(
        `Server running on http://localhost:${PORT} (MongoDB connected)`,
      );
      console.log(
        `Market data: ${process.env.MARKET_PROVIDER || "yahoo"} | Payments: ${
          process.env.RAZORPAY_KEY_ID ? "Razorpay" : "MOCK (no Razorpay keys)"
        }`,
      );
    });
  })
  .catch((err) => {
    console.error("MongoDB connection error:", err.message);
    process.exit(1);
  });
