import express from 'express';
import Whiteboard from '../models/Whiteboard.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();
router.use(requireAuth);

// GET /api/whiteboards
router.get('/', async (req, res, next) => {
  try {
    const boards = await Whiteboard.find({ userId: req.user._id }).sort({ updatedAt: -1 });
    res.json({ boards });
  } catch (err) {
    next(err);
  }
});

// POST /api/whiteboards
router.post('/', async (req, res, next) => {
  try {
    const {
      title = 'Untitled Study Canvas',
      subject = 'General',
      backgroundStyle = 'dots',
      strokes = [],
      stickies = [],
      texts = [],
    } = req.body;

    const board = await Whiteboard.create({
      userId: req.user._id,
      title,
      subject,
      backgroundStyle,
      strokes,
      stickies,
      texts,
    });
    res.status(201).json(board);
  } catch (err) {
    next(err);
  }
});

// PUT /api/whiteboards/:id
router.put('/:id', async (req, res, next) => {
  try {
    const board = await Whiteboard.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      req.body,
      { new: true, runValidators: true }
    );
    if (!board) return res.status(404).json({ error: 'Whiteboard not found' });
    res.json(board);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/whiteboards/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const deleted = await Whiteboard.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!deleted) return res.status(404).json({ error: 'Whiteboard not found' });
    res.json({ message: 'Whiteboard deleted', id: req.params.id });
  } catch (err) {
    next(err);
  }
});

export default router;
