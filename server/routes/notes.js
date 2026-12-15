import express from 'express';
import Note from '../models/Note.js';
import { requireAuth } from '../middleware/auth.js';
import {
  embedTextsWithPython,
  RETRIEVAL_EMBEDDING_VERSION,
} from '../utils/ragEngine.js';

const router = express.Router();
router.use(requireAuth);

// GET /api/notes
router.get('/', async (req, res, next) => {
  try {
    const { search = '', subject = 'All' } = req.query;
    const query = { userId: req.user._id };

    if (subject && subject !== 'All') {
      query.subject = subject;
    }

    if (search.trim()) {
      const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      query.$or = [
        { title: regex },
        { content: regex },
        { subject: regex },
        { tags: regex },
      ];
    }

    const notes = await Note.find(query).sort({ pinned: -1, updatedAt: -1 });
    const subjects = await Note.distinct('subject', { userId: req.user._id });
    res.json({ notes, subjects: subjects.sort() });
  } catch (err) {
    next(err);
  }
});

// POST /api/notes
router.post('/', async (req, res, next) => {
  try {
    const {
      title = 'Quick Study Note',
      content,
      subject = 'General',
      colorTheme = 'ivory',
      pinned = false,
      isSticky = true,
      pasteOrigin = 'manual',
      tags = [],
    } = req.body;

    if (!content || !content.trim()) {
      return res.status(400).json({ error: 'Note content is required' });
    }

    let embedding = [];
    let embeddingVersion = '';
    try {
      const [vec] = await embedTextsWithPython([`${title.trim()}\n${content.trim()}`]);
      if (vec) {
        embedding = vec;
        embeddingVersion = RETRIEVAL_EMBEDDING_VERSION;
      }
    } catch {
      // Note still saves even if embedding service is temporarily unavailable
    }

    const rotation = Number(((Math.random() - 0.5) * 2.4).toFixed(2));
    const note = await Note.create({
      userId: req.user._id,
      title: title.trim() || 'Quick Study Note',
      content: content.trim(),
      subject: subject.trim() || 'General',
      colorTheme,
      pinned,
      isSticky,
      pasteOrigin,
      rotation,
      tags,
      embedding,
      embeddingVersion,
    });

    res.status(201).json(note);
  } catch (err) {
    next(err);
  }
});

// PUT /api/notes/:id
router.put('/:id', async (req, res, next) => {
  try {
    const updatePayload = { ...req.body };
    if (updatePayload.title || updatePayload.content) {
      try {
        const existing = await Note.findOne({ _id: req.params.id, userId: req.user._id });
        if (existing) {
          const textToEmbed = `${updatePayload.title ?? existing.title}\n${
            updatePayload.content ?? existing.content
          }`;
          const [vec] = await embedTextsWithPython([textToEmbed]);
          if (vec) {
            updatePayload.embedding = vec;
            updatePayload.embeddingVersion = RETRIEVAL_EMBEDDING_VERSION;
          }
        }
      } catch {
        // ignore embedding failure on edit
      }
    }

    const updated = await Note.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      updatePayload,
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(404).json({ error: 'Note not found' });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// PATCH /api/notes/:id/pin
router.patch('/:id/pin', async (req, res, next) => {
  try {
    const note = await Note.findOne({ _id: req.params.id, userId: req.user._id });
    if (!note) return res.status(404).json({ error: 'Note not found' });
    note.pinned = !note.pinned;
    await note.save();
    res.json(note);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/notes/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const deleted = await Note.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
    if (!deleted) return res.status(404).json({ error: 'Note not found' });
    res.json({ message: 'Note deleted', id: req.params.id });
  } catch (err) {
    next(err);
  }
});

export default router;
