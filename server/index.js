import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import authRoutes from './routes/auth.js';
import notesRoutes from './routes/notes.js';
import whiteboardRoutes from './routes/whiteboards.js';
import ragRoutes from './routes/rag.js';

dotenv.config({ override: true });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5000;
const MONGODB_URI =
  process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/lumina_studydesk';

app.use(cors());
app.use(express.json({ limit: '6mb' }));

// Clean health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    ok: mongoose.connection.readyState === 1,
    service: 'Lumina StudyDesk API',
    status: mongoose.connection.readyState === 1 ? 'online' : 'connecting',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/notes', notesRoutes);
app.use('/api/whiteboards', whiteboardRoutes);
app.use('/api/rag', ragRoutes);

// Serve built React frontend in production
const clientDistPath = path.resolve(__dirname, '../client/dist');
if (fs.existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

// Central error handler
app.use((err, req, res, next) => {
  console.error('API Error:', err);
  res.status(err.status || 500).json({
    error: err.message || 'Internal server error',
  });
});

async function startServer() {
  try {
    await mongoose.connect(MONGODB_URI, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 12000,
      socketTimeoutMS: 45000,
      family: 4,
    });
    console.log('Lumina StudyDesk database connected.');

    mongoose.connection.on('error', (dbErr) => {
      console.error('Database connection warning:', dbErr.message);
    });

    const server = app.listen(PORT, () => {
      console.log(`Lumina StudyDesk server listening on http://127.0.0.1:${PORT}`);
    });
    server.requestTimeout = 120000;
  } catch (err) {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  }
}

startServer();
