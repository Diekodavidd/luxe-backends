import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { User } from '../models/index.js';
import { requireAuth, signToken } from '../middleware/auth.js';
import { httpError, wrap } from '../middleware/error.js';

const r = Router();
const EMAIL = /^\S+@\S+\.\S+$/;
const publicUser = (u) => ({ id: u._id, name: u.name, email: u.email, role: u.role, phone: u.phone || '' });

r.post('/register', wrap(async (req, res) => {
  const { name = '', email = '', password = '' } = req.body || {};
  if (!name.trim()) throw httpError(400, 'Please enter your name.');
  if (!EMAIL.test(email)) throw httpError(400, 'Enter a valid email address.');
  if (password.length < 8) throw httpError(400, 'Password must be at least 8 characters.');
  if (await User.findOne({ email: email.toLowerCase() })) throw httpError(409, 'An account with that email already exists. Try signing in.');
  const user = await User.create({ name: name.trim(), email, passwordHash: await bcrypt.hash(password, 11) });
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
}));

// Password reset request. Always answers the same way so it never reveals which emails have accounts.
// TODO: connect an email service and send a signed, expiring reset link to the account address.
r.post('/forgot', wrap(async (req, res) => {
  const { email = '' } = req.body || {};
  if (EMAIL.test(email)) {
    const user = await User.findOne({ email: email.toLowerCase() });
    if (user) console.log('[auth] password reset requested for', user.email);
  }
  res.json({ ok: true });
}));

r.post('/login', wrap(async (req, res) => {
  const { email = '', password = '' } = req.body || {};
  const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) throw httpError(401, 'Email or password is incorrect.');
  res.json({ token: signToken(user), user: publicUser(user) });
}));

r.get('/me', requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));

r.patch('/me', requireAuth, wrap(async (req, res) => {
  const { name, phone, password, currentPassword } = req.body || {};
  if (typeof name === 'string') req.user.name = name.trim();
  if (typeof phone === 'string') req.user.phone = phone.trim();
  if (password) {
    const me = await User.findById(req.user._id).select('+passwordHash');
    if (!currentPassword || !(await bcrypt.compare(currentPassword, me.passwordHash))) throw httpError(400, 'Your current password is incorrect.');
    if (password.length < 8) throw httpError(400, 'Password must be at least 8 characters.');
    req.user.passwordHash = await bcrypt.hash(password, 11);
  }
  await req.user.save();
  res.json({ user: publicUser(req.user) });
}));

export default r;
