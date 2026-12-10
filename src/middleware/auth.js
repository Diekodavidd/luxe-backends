import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/index.js';

export const signToken = (user) => jwt.sign({ sub: String(user._id), role: user.role }, env.jwtSecret, { expiresIn: '14d' });

async function load(req) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return null;
  try {
    const payload = jwt.verify(token, env.jwtSecret);
    return await User.findById(payload.sub);
  } catch {
    return null;
  }
}

/** Attaches req.user when a valid token is sent, otherwise carries on as a guest. */
export async function optionalAuth(req, _res, next) {
  req.user = await load(req);
  next();
}
export async function requireAuth(req, res, next) {
  req.user = await load(req);
  if (!req.user) return res.status(401).json({ error: 'Please sign in.' });
  next();
}
export async function requireAdmin(req, res, next) {
  req.user = await load(req);
  if (!req.user) return res.status(401).json({ error: 'Please sign in.' });
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access only.' });
  next();
}
