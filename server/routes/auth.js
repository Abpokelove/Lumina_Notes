import express from 'express';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import { requireAuth, signAuthToken } from '../middleware/auth.js';
import { seedUserWorkspace } from '../seed/studySeed.js';

const router = express.Router();

function serializeUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    studyFocus: user.studyFocus,
    courses: user.courses?.length ? user.courses : ['General'],
  };
}

// POST /api/auth/register
router.post('/register', async (req, res, next) => {
  try {
    const { name, email, password, studyFocus } = req.body;

    if (!name || !name.trim() || !email || !email.trim() || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required.' });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      studyFocus: studyFocus?.trim() || 'General Studies',
      courses: ['General'],
    });

    // Provision a clean empty whiteboard & welcome prompt (no demo notes or fake PDFs)
    await seedUserWorkspace(user._id);

    const token = signAuthToken(user);
    res.status(201).json({
      token,
      user: serializeUser(user),
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/login
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = signAuthToken(user);
    res.json({
      token,
      user: serializeUser(user),
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: serializeUser(req.user) });
});

// POST /api/auth/courses — add a custom course/subject for this user
router.post('/courses', requireAuth, async (req, res, next) => {
  try {
    const courseName = req.body?.name?.trim();
    if (!courseName) {
      return res.status(400).json({ error: 'Course name is required.' });
    }

    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ error: 'User not found.' });

    const exists = (user.courses || []).some(
      (c) => c.toLowerCase() === courseName.toLowerCase()
    );
    if (!exists) {
      user.courses = [...(user.courses || ['General']), courseName];
      await user.save();
    }

    res.status(201).json({ courses: user.courses });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/auth/courses/:name — remove a custom course (keeps 'General')
router.delete('/courses/:name', requireAuth, async (req, res, next) => {
  try {
    const target = decodeURIComponent(req.params.name).trim();
    if (target.toLowerCase() === 'general') {
      return res.status(400).json({ error: 'The default General course cannot be removed.' });
    }

    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ error: 'User not found.' });

    user.courses = (user.courses || ['General']).filter(
      (c) => c.toLowerCase() !== target.toLowerCase()
    );
    if (user.courses.length === 0) user.courses = ['General'];
    await user.save();

    res.json({ courses: user.courses });
  } catch (err) {
    next(err);
  }
});

export default router;
