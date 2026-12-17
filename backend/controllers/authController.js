import jwt from "jsonwebtoken";
import validator from "validator";
import User from "../model/UserModel.js";

const cookieOptions = {
  httpOnly: true,
  sameSite: "lax", // localhost:5173 -> localhost:3002 is same-site
  secure: process.env.NODE_ENV === "production",
  maxAge: 24 * 60 * 60 * 1000,
};

const signToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: "1d" });

const isStrongPassword = (p) =>
  p.length >= 8 &&
  /[a-zA-Z]/.test(p) &&
  /[0-9]/.test(p) &&
  /[^a-zA-Z0-9]/.test(p);

export const signup = async (req, res) => {
  try {
    const { email, username, password } = req.body || {};

    if (!email || !username || !password)
      return res.status(400).json({ message: "All fields are required" });

    if (!validator.isEmail(email))
      return res.status(400).json({ message: "Invalid email format" });

    if (!isStrongPassword(password))
      return res.status(400).json({
        message:
          "Password must be at least 8 characters and include a letter, a number and a special character",
      });

    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing)
      return res.status(409).json({ message: "Email already exists" });

    await User.create({ email, username, password });
    res.status(201).json({ message: "Signup successful!" });
  } catch (err) {
    console.error("Signup error:", err);
    res.status(500).json({ message: "Server error during signup" });
  }
};

export const login = async (req, res) => {
  try {
    const { email, password } = req.body || {};

    if (!email || !password)
      return res.status(400).json({ message: "All fields are required" });

    const user = await User.findOne({ email: String(email).toLowerCase() });
    if (!user || !(await user.comparePassword(password)))
      return res.status(401).json({ message: "Invalid email or password" });

    const token = signToken(user._id);
    res.cookie("token", token, cookieOptions);
    res.status(200).json({
      message: "Login successful!",
      token,
      user: { id: user._id, email: user.email, username: user.username },
    });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ message: "Server error during login" });
  }
};

export const me = async (req, res) => {
  try {
    const user = await User.findById(req.userId).select("email username");
    if (!user) return res.status(401).json({ message: "User not found" });
    res.json({ user: { id: user._id, email: user.email, username: user.username } });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
};

export const logout = (req, res) => {
  res.clearCookie("token", { ...cookieOptions, maxAge: undefined });
  res.json({ message: "Logged out" });
};
