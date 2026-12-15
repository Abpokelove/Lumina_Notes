import { spawn } from 'child_process';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORKER_PATH = path.resolve(__dirname, '../rag_python/rag_worker.py');
export const RETRIEVAL_EMBEDDING_VERSION = 'gemini-embedding-2-retrieval-v1';
const PYTHON_BIN =
  process.env.PYTHON_BIN || (process.platform === 'win32' ? 'python' : 'python3');

function runPythonWorker(payload, timeoutMs = 120000) {
  return new Promise((resolve, reject) => {
    const child = spawn(PYTHON_BIN, ['-B', WORKER_PATH], {
      env: {
        ...process.env,
        PYTHONIOENCODING: 'utf-8',
        PYTHONDONTWRITEBYTECODE: '1',
      },
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill('SIGKILL');
        reject(new Error('Python RAG worker timed out.'));
      }
    }, timeoutMs);

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString('utf-8');
    });

    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString('utf-8');
    });

    child.on('error', (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(err);
      }
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);

      if (code !== 0) {
        return reject(new Error(stderr.trim() || `Python worker exited with code ${code}`));
      }

      try {
        const startMarker = '__LUMINA_JSON_START__';
        const endMarker = '__LUMINA_JSON_END__';
        const sIdx = stdout.indexOf(startMarker);
        const eIdx = stdout.lastIndexOf(endMarker);
        const jsonText =
          sIdx !== -1 && eIdx > sIdx
            ? stdout.slice(sIdx + startMarker.length, eIdx).trim()
            : stdout.trim();

        const parsed = JSON.parse(jsonText);
        if (parsed?.error) {
          return reject(new Error(parsed.error));
        }
        resolve(parsed);
      } catch (parseErr) {
        reject(new Error(`Invalid JSON from Python RAG worker: ${parseErr.message}`));
      }
    });

    child.stdin.write(JSON.stringify(payload));
    child.stdin.end();
  });
}

export async function ingestFileWithPython(buffer, originalName) {
  const safeName = originalName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const tmpPath = path.join(os.tmpdir(), `lumina_${Date.now()}_${safeName}`);
  await fs.writeFile(tmpPath, buffer);
  try {
    return await runPythonWorker({
      action: 'ingest',
      filePath: tmpPath,
      fileName: originalName,
    });
  } finally {
    await fs.unlink(tmpPath).catch(() => {});
  }
}

export async function embedTextsWithPython(texts) {
  if (!Array.isArray(texts) || texts.length === 0) return [];
  const res = await runPythonWorker(
    { action: 'embed', texts, taskType: 'RETRIEVAL_DOCUMENT' },
    45000
  );
  return res.embeddings || [];
}

export async function askPythonRag(question, mode, documents = [], notes = []) {
  const corpus = [];

  for (const doc of documents) {
    for (const chunk of doc.chunks || []) {
      corpus.push({
        sourceType: 'document',
        docId: String(doc._id),
        docTitle: doc.title,
        chunkIndex: chunk.index,
        text: chunk.text,
        embedding: chunk.embedding || [],
        embeddingVersion: chunk.embeddingVersion || '',
      });
    }
  }

  for (const note of notes) {
    corpus.push({
      sourceType: 'note',
      docId: String(note._id),
      docTitle: `Note: ${note.title}`,
      chunkIndex: 0,
      text: `${note.title}\n${note.content}`,
      embedding: note.embedding || [],
      embeddingVersion: note.embeddingVersion || '',
    });
  }

  return runPythonWorker({
    action: 'ask',
    question,
    mode,
    chunks: corpus,
  });
}
