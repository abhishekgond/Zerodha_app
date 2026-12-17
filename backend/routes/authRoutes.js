import express from "express";
import { rateLimit } from "express-rate-limit";
import { signup, login, me, logout } from "../controllers/authController.js";
import { requireAuth } from "../middleware/auth.js";

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 30,
  skip: () => process.env.NODE_ENV === "test",
  message: { message: "Too many attempts, try again in a few minutes" },
});

router.post("/signup", authLimiter, signup);
router.post("/login", authLimiter, login);
router.post("/logout", logout);
router.get("/me", requireAuth, me);

export default router;
