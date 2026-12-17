import jwt from "jsonwebtoken";

// Accepts the token from the httpOnly cookie OR an "Authorization: Bearer" header
export const requireAuth = (req, res, next) => {
  const header = req.headers.authorization;
  const token =
    req.cookies?.token ||
    (header && header.startsWith("Bearer ") ? header.slice(7) : null);

  if (!token) return res.status(401).json({ message: "Not authenticated" });

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.userId = payload.id;
    next();
  } catch {
    return res.status(401).json({ message: "Session expired, please login again" });
  }
};
