import express from 'express';
import multer from 'multer';
import StudyDocument from '../models/StudyDocument.js';
import Note from '../models/Note.js';
import ChatMessage from '../models/ChatMessage.js';
import { requireAuth } from '../middleware/auth.js';
import { askPythonRag, ingestFileWithPython } from '../utils/ragEngine.js';

const router = express.Router();
router.use(requireAuth);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

// GET /api/rag/documents
router.get('/documents', async (req, res, next) => {
  try {
    const documents = await StudyDocument.find({ userId: req.user._id })
      .select('-chunks')
      .sort({ createdAt: -1 });
    res.json({ documents });
  } catch (err) {
    next(err);
  }
});

// POST /api/rag/upload — chunk & embed via Python google-genai (gemini-embedding-2, 768 dims)
router.post('/upload', upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Please select a file (.pdf, .txt, .md, .csv) to upload.' });
    }

    const { originalname, size, buffer } = req.file;
    const title = req.body?.title?.trim() || originalname.replace(/\.[^.]+$/, '');
    const subject = req.body?.subject?.trim() || 'Uploaded Material';

    const result = await ingestFileWithPython(buffer, originalname);

    const ext = originalname.split('.').pop()?.toLowerCase() || 'txt';
    const fileType = ['pdf', 'txt', 'md', 'csv', 'json'].includes(ext) ? ext : 'txt';

    const doc = await StudyDocument.create({
      userId: req.user._id,
      title,
      fileName: originalname,
      fileType,
      fileSize: size,
      subject,
      summaryPreview: result.summaryPreview || '',
      totalWords: result.totalWords || 0,
      totalChunks: result.chunks?.length || 0,
      chunks: result.chunks || [],
    });

    const responseDoc = doc.toObject();
    delete responseDoc.chunks;
    responseDoc.usedOcr = Boolean(result.usedOcr);
    res.status(201).json(responseDoc);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/rag/documents/:id
router.delete('/documents/:id', async (req, res, next) => {
  try {
    const deleted = await StudyDocument.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!deleted) return res.status(404).json({ error: 'Document not found' });
    res.json({ message: 'Document removed from Study Library', id: req.params.id });
  } catch (err) {
    next(err);
  }
});

// GET /api/rag/messages
router.get('/messages', async (req, res, next) => {
  try {
    const messages = await ChatMessage.find({ userId: req.user._id })
      .sort({ createdAt: 1 })
      .limit(80);
    res.json({ messages });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/rag/messages
router.delete('/messages', async (req, res, next) => {
  try {
    await ChatMessage.deleteMany({ userId: req.user._id });
    res.json({ message: 'Study chat cleared' });
  } catch (err) {
    next(err);
  }
});

// POST /api/rag/ask — vector search + gemini-3.8-flash generation via Python google-genai
router.post('/ask', async (req, res, next) => {
  try {
    const {
      question,
      documentIds = [],
      includeNotes = true,
      mode = 'answer',
    } = req.body;

    if (!question || !question.trim()) {
      return res.status(400).json({ error: 'Please enter a study question.' });
    }

    const docFilter =
      Array.isArray(documentIds) && documentIds.length > 0
        ? { _id: { $in: documentIds }, userId: req.user._id }
        : { userId: req.user._id };

    const [documents, notes] = await Promise.all([
      StudyDocument.find(docFilter),
      includeNotes ? Note.find({ userId: req.user._id }) : Promise.resolve([]),
    ]);

    const { answer, citations, generatedEmbeddings = [] } = await askPythonRag(
      question.trim(),
      mode,
      documents,
      notes
    );

    // Cache any newly computed 768d embeddings back to MongoDB so follow-up questions are fast
    if (generatedEmbeddings.length > 0) {
      const docUpdates = new Map();
      const noteOps = [];
      for (const item of generatedEmbeddings) {
        if (item.sourceType === 'note') {
          noteOps.push(
            Note.updateOne(
              { _id: item.docId, userId: req.user._id },
              {
                $set: {
                  embedding: item.embedding,
                  embeddingVersion: item.embeddingVersion || '',
                },
              }
            )
          );
        } else {
          if (!docUpdates.has(item.docId)) docUpdates.set(item.docId, []);
          docUpdates.get(item.docId).push(item);
        }
      }
      const docOps = Array.from(docUpdates.entries()).map(([docId, items]) => {
        const setObj = {};
        for (const it of items) {
          setObj[`chunks.${it.chunkIndex}.embedding`] = it.embedding;
          setObj[`chunks.${it.chunkIndex}.embeddingVersion`] = it.embeddingVersion || '';
        }
        return StudyDocument.updateOne({ _id: docId, userId: req.user._id }, { $set: setObj });
      });
      await Promise.all([...noteOps, ...docOps]).catch(() => {});
    }

    const userMsg = await ChatMessage.create({
      userId: req.user._id,
      role: 'user',
      content: question.trim(),
      mode,
      citations: [],
    });

    const assistantMsg = await ChatMessage.create({
      userId: req.user._id,
      role: 'assistant',
      content: answer,
      mode,
      citations: citations || [],
    });

    res.status(201).json({
      userMessage: userMsg,
      assistantMessage: assistantMsg,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
