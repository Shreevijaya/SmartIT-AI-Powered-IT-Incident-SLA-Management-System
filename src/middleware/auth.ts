import crypto from "node:crypto";
import express from "express";
import { adminAuth } from "../lib/firebase-admin.ts";
import {
  findUserById,
  StoredUserRecord,
  upsertFirebaseUser,
} from "../db/repository.ts";
import type { UserRole } from "../types/itsm.ts";

const JWT_SECRET_KEY = (() => {
  const envSecret = (process.env.JWT_SECRET || "").trim();
  if (envSecret.length >= 32) return Buffer.from(envSecret, "utf8");
  return crypto.randomBytes(32);
})();

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

export function signJwt(payload: { sub: string; uid: string; role: string }): string {
  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const nowSec = Math.floor(Date.now() / 1000);
  const body = base64UrlEncode(
    JSON.stringify({ ...payload, iat: nowSec, exp: nowSec + 86400 })
  );
  const signature = crypto
    .createHmac("sha256", JWT_SECRET_KEY)
    .update(`${header}.${body}`)
    .digest();
  return `${header}.${body}.${base64UrlEncode(signature)}`;
}

export function verifyJwt(token: string): { sub: string; uid: string; role: string } | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expected = base64UrlEncode(
      crypto.createHmac("sha256", JWT_SECRET_KEY).update(`${header}.${body}`).digest()
    );
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const decoded = JSON.parse(Buffer.from(body, "base64").toString("utf8")) as {
      sub: string;
      uid: string;
      role: string;
      exp: number;
    };
    if (!decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) return null;
    return decoded;
  } catch {
    return null;
  }
}

export interface AuthedRequest extends express.Request {
  authUser?: StoredUserRecord;
}

export async function requireAuth(
  req: AuthedRequest,
  res: express.Response,
  next: express.NextFunction
) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Authentication required", code: "UNAUTHORIZED" });
  }
  const token = header.slice(7).trim();
  if (!token) {
    return res.status(401).json({ error: "Authentication required", code: "UNAUTHORIZED" });
  }

  try {
    // 1. Try server-signed HS256 JWT first
    const claims = verifyJwt(token);
    if (claims) {
      const user = await findUserById(claims.uid);
      if (!user || user.status === "Deactivated") {
        return res
          .status(401)
          .json({ error: "Account unavailable or deactivated", code: "UNAUTHORIZED" });
      }
      req.authUser = user;
      return next();
    }

    // 2. Otherwise verify Firebase ID Token via Firebase Admin SDK
    const decoded = await adminAuth.verifyIdToken(token);
    const email = decoded.email;
    if (!email) {
      return res
        .status(401)
        .json({ error: "Authenticated account lacks an email claim", code: "INVALID_TOKEN" });
    }
    const user = await upsertFirebaseUser({
      uid: decoded.uid,
      email,
      name: decoded.name,
      avatarUrl: decoded.picture,
    });
    if (user.status === "Deactivated") {
      return res
        .status(403)
        .json({ error: "This account is deactivated.", code: "ACCOUNT_DEACTIVATED" });
    }
    req.authUser = user;
    return next();
  } catch (err) {
    console.error("Auth verification failed:", err);
    return res
      .status(401)
      .json({ error: "Invalid or expired authentication token", code: "INVALID_TOKEN" });
  }
}

export function requireRoles(...roles: UserRole[]) {
  return (req: AuthedRequest, res: express.Response, next: express.NextFunction) => {
    if (!req.authUser || !roles.includes(req.authUser.role)) {
      return res.status(403).json({
        error: "Insufficient permissions for this operation",
        code: "FORBIDDEN",
      });
    }
    return next();
  };
}
