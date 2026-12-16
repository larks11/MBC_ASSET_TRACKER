import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import * as authModule from "../middleware/auth.js";
import httpError from "../utils/httpError.js";

// Gamiton ang imong existing nga middleware/auth.js kung makit-an ang mga function niini.
// Kung dili, mogamit og kaugalingong JWT check (Bearer token, JWT_SECRET, ug User.role === "admin").
// FAIL-CLOSED: dili gyud ma-open ang admin routes sa walay login.

const pick = (names) => {
  for (const n of names) if (typeof authModule[n] === "function") return authModule[n];
  return null;
};

const existingProtect = pick(["protect", "authenticate", "requireAuth", "auth", "verifyToken", "authMiddleware"]);
const existingAdmin = pick(["adminOnly", "requireAdmin", "isAdmin", "admin", "authorizeAdmin"]);

const fallbackProtect = async (req, res, next) => {
  try {
    const h = req.headers.authorization || "";
    const token = h.startsWith("Bearer ") ? h.slice(7) : null;
    if (!token) throw httpError(401, "Not authenticated");
    let payload;
    try {
      payload = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      throw httpError(401, "Invalid or expired token");
    }
    const id = payload.id || payload._id || payload.sub || payload.userId;
    const User = mongoose.models.User;
    const user = User && id ? await User.findById(id).lean() : null;
    if (!user) throw httpError(401, "User not found");
    req.user = user;
    next();
  } catch (e) {
    next(e);
  }
};

const fallbackAdmin = (req, res, next) => {
  const u = req.user;
  if (u && (u.role === "admin" || u.isAdmin === true)) return next();
  next(httpError(403, "Admin lang ang pwede"));
};

const fallbackSuper = (req, res, next) => {
  const u = req.user;
  if (u && u.role === "admin" && u.isSuperAdmin === true) return next();
  next(httpError(403, "Super Admin lang ang pwede"));
};
const existingSuper = pick(["superAdminOnly"]);

export const protect = existingProtect || fallbackProtect;
// Kung ang existing admin guard dili mo-gana, ang fallback ang mo-check pagkahuman sa protect
export const adminOnly = existingAdmin || fallbackAdmin;
export const superAdminOnly = existingSuper || fallbackSuper;
export const guardInfo = { protect: existingProtect ? "middleware/auth.js" : "fallback JWT", admin: existingAdmin ? "middleware/auth.js" : "fallback role check" };
