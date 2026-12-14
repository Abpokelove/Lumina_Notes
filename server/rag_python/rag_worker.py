"""
Lumina StudyDesk — Python RAG Worker using official `google-genai` SDK.
Implements the 4 RAG steps:
  1. CHUNK  (size=500, overlap=80)
  2. EMBED  (gemini-embedding-2, 768 dimensions)
  3. SEARCH (cosine similarity vector search via NumPy)
  4. GENERATE (gemini-3.8-flash with strict grounding)
"""

import json
import os
import re
import sys
import warnings
from pathlib import Path

warnings.filterwarnings("ignore")

import numpy as np
from dotenv import load_dotenv
from google import genai
from google.genai import types

# Load server/.env if present without overriding system environment keys
ENV_PATH = Path(__file__).resolve().parent.parent / ".env"
if ENV_PATH.exists():
    load_dotenv(dotenv_path=ENV_PATH, override=False)

CHAT_MODEL = "gemini-3.5-flash-lite"
FALLBACK_CHAT_MODELS = ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.1-flash-lite"]
EMBED_MODEL = "gemini-embedding-2"
DIMENSIONS = 768

STOPWORDS = {
    "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "how",
    "in", "is", "it", "of", "on", "or", "that", "the", "this", "to", "was",
    "what", "when", "where", "which", "who", "why", "with", "explain", "define",
    "describe", "tell", "me", "about", "does", "do", "can", "could",
}

client = genai.Client(
    http_options=types.HttpOptions(
        timeout=10000,
        retry_options=types.HttpRetryOptions(attempts=1),
    )
)


def clean_text(text: str) -> str:
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = re.sub(r"^--\s*\d+\s+of\s+\d+\s*--$", "", text, flags=re.MULTILINE)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


# ---------- STEP 1: CHUNK ----------
def chunk_text(text: str, size: int = 500, overlap: int = 80) -> list[str]:
    cleaned = clean_text(text)
    if not cleaned:
        return []

    paragraphs = [p.strip() for p in re.split(r"\n\s*\n", cleaned) if p.strip()]
    chunks: list[str] = []
    current = ""

    for para in paragraphs:
        if current and len(current) + 2 + len(para) <= size:
            current = f"{current}\n\n{para}"
        elif not current and len(para) <= size:
            current = para
        else:
            if current:
                chunks.append(current)
            if len(para) <= size:
                current = para
            else:
                step = max(1, size - overlap)
                for i in range(0, len(para), step):
                    piece = para[i : i + size].strip()
                    if piece:
                        chunks.append(piece)
                current = ""

    if current:
        chunks.append(current)

    return chunks


# ---------- STEP 2: EMBED ----------
def embed_texts(texts: list[str]) -> list[list[float]]:
    if not texts:
        return []
    vectors: list[list[float]] = []
    batch_size = 20
    for i in range(0, len(texts), batch_size):
        batch = [t if (t and t.strip()) else "empty" for t in texts[i : i + batch_size]]
        res = None
        for attempt in range(2):
            try:
                res = client.models.embed_content(
                    model=EMBED_MODEL,
                    contents=batch,
                    config=types.EmbedContentConfig(output_dimensionality=DIMENSIONS),
                )
                break
            except Exception as exc:
                if attempt == 0 and any(k in str(exc).upper() for k in ("SSL", "HANDSHAKE", "TIMEOUT", "503", "504", "429")):
                    continue
                raise
        for emb in res.embeddings:
            vals = list(emb.values or [])
            if len(vals) != DIMENSIONS:
                vals = (vals + [0.0] * DIMENSIONS)[:DIMENSIONS]
            vectors.append(vals)
    return vectors


def generate_with_fallback(contents, system_instruction: str | None = None, temperature: float = 0.2):
    models_to_try = [CHAT_MODEL, *FALLBACK_CHAT_MODELS]
    last_err = None
    for model_name in models_to_try:
        try:
            config = (
                types.GenerateContentConfig(
                    system_instruction=system_instruction,
                    temperature=temperature,
                    max_output_tokens=700,
                )
                if system_instruction
                else None
            )
            return client.models.generate_content(
                model=model_name,
                contents=contents,
                config=config,
            )
        except Exception as exc:
            last_err = exc
            msg = str(exc).upper()
            transient_tokens = (
                "503", "504", "429", "404", "NOT_FOUND",
                "UNAVAILABLE", "DEADLINE", "TIMEOUT", "TIMED OUT",
                "OVERLOAD", "SSL", "HANDSHAKE",
            )
            if any(tok in msg for tok in transient_tokens):
                continue
            raise
    raise last_err


def extract_pdf_text_with_gemini(pdf_path: str) -> tuple[str, bool]:
    """
    Extracts text using PyMuPDF first; if the PDF is image-based (scanned/slide images),
    uses Gemini multimodal understanding directly on the PDF bytes.
    """
    import pymupdf

    doc = pymupdf.open(pdf_path)
    try:
        pages_text = [page.get_text("text") for page in doc]
    finally:
        doc.close()

    joined = clean_text("\n\n".join(pages_text))
    alpha_count = len(re.findall(r"[A-Za-z0-9]", joined))
    if alpha_count >= 80:
        return joined, False

    # Image-only or scanned PDF: send PDF to Gemini to transcribe study content
    pdf_bytes = Path(pdf_path).read_bytes()
    response = generate_with_fallback(
        contents=[
            types.Part.from_bytes(data=pdf_bytes, mime_type="application/pdf"),
            (
                "Transcribe and extract all readable study content, headings, definitions, "
                "diagrams' labels, and bullet points from every page of this PDF accurately. "
                "Preserve structure as clean paragraphs without inventing anything."
            ),
        ]
    )
    extracted = clean_text(response.text or "")
    return extracted, True


def handle_ingest(payload: dict) -> dict:
    file_path = payload.get("filePath")
    file_name = payload.get("fileName", "")
    raw_text = payload.get("text", "")
    used_ocr = False

    if file_path:
        lower = file_name.lower() or file_path.lower()
        if lower.endswith(".pdf"):
            raw_text, used_ocr = extract_pdf_text_with_gemini(file_path)
        else:
            raw_text = clean_text(Path(file_path).read_text(encoding="utf-8", errors="ignore"))
    else:
        raw_text = clean_text(raw_text)

    if len(raw_text) < 20:
        return {
            "error": "Could not extract readable text from this document.",
        }

    pieces = chunk_text(raw_text)
    vectors = embed_texts(pieces)

    chunks = []
    for idx, piece in enumerate(pieces):
        chunks.append(
            {
                "index": idx,
                "text": piece,
                "wordCount": len(piece.split()),
                "embedding": vectors[idx],
            }
        )

    summary_preview = re.sub(r"\s+", " ", raw_text)[:260].strip()
    return {
        "summaryPreview": summary_preview,
        "totalWords": len(raw_text.split()),
        "usedOcr": used_ocr,
        "chunks": chunks,
    }


def handle_embed(payload: dict) -> dict:
    texts = payload.get("texts") or []
    vectors = embed_texts(texts)
    return {"embeddings": vectors}


# ---------- STEP 3 & 4: SEARCH + GENERATE ----------
def cosine_similarities(query_vec: list[float], vectors: list[list[float]]) -> np.ndarray:
    q = np.asarray(query_vec, dtype=np.float32)
    q_norm = float(np.linalg.norm(q))
    if q_norm == 0.0 or len(vectors) == 0:
        return np.zeros(len(vectors), dtype=np.float32)

    scores = np.zeros(len(vectors), dtype=np.float32)
    for idx, vec in enumerate(vectors):
        if not vec or len(vec) != len(q):
            continue
        v = np.asarray(vec, dtype=np.float32)
        v_norm = float(np.linalg.norm(v))
        if v_norm > 0.0:
            scores[idx] = float(np.dot(q, v)) / (q_norm * v_norm)
    return scores


def extractive_fallback(question: str, mode: str, top_chunks: list[dict]) -> str:
    """Cleanly summarizes retrieved chunks if all remote LLM models are temporarily overloaded."""
    q_words = {
        w for w in re.findall(r"[a-z0-9]+", question.lower())
        if len(w) > 2 and w not in STOPWORDS
    }
    scored_lines = []
    for rank, chunk in enumerate(top_chunks):
        units = [
            u.strip()
            for u in re.split(r"(?<=[.!?])\s+|\n+", chunk.get("text", ""))
            if len(u.strip()) > 20
        ]
        for u in units:
            u_words = set(re.findall(r"[a-z0-9]+", u.lower()))
            overlap = len(q_words & u_words)
            scored_lines.append((overlap * 3 + (len(top_chunks) - rank) * 0.4, u, chunk.get("docTitle", "")))

    scored_lines.sort(key=lambda x: -x[0])
    picked = []
    seen = set()
    for _, line, title in scored_lines:
        sig = line[:48].lower()
        if sig not in seen:
            seen.add(sig)
            picked.append((line, title))
        if len(picked) >= 4:
            break

    if not picked:
        return top_chunks[0]["text"]

    if mode == "quiz":
        return "\n\n".join(
            f"Q{i+1}. Based on {t}, explain this concept:\n• Answer: {l}"
            for i, (l, t) in enumerate(picked[:3])
        )
    if mode == "summary":
        return "Key Study Summary:\n\n" + "\n".join(f"• {l}" for l, _ in picked)

    lead = picked[0][0]
    rest = [l for l, _ in picked[1:]]
    if rest:
        return f"{lead}\n\nKey Points:\n" + "\n".join(f"• {l}" for l in rest)
    return lead


def handle_ask(payload: dict) -> dict:
    question = (payload.get("question") or "").strip()
    mode = payload.get("mode") or "answer"
    corpus = payload.get("chunks") or []

    if not question:
        return {"error": "Question is required."}

    if not corpus:
        return {
            "answer": "This information is not available in your uploaded study materials. Please upload a document first.",
            "citations": [],
        }

    # Embed any chunks missing a valid 768-dim embedding (e.g., notes or legacy docs)
    missing_indices = [
        i for i, c in enumerate(corpus)
        if not isinstance(c.get("embedding"), list) or len(c.get("embedding")) != DIMENSIONS
    ]
    generated_embeddings = []
    if missing_indices:
        missing_texts = [corpus[i]["text"] for i in missing_indices]
        new_vecs = embed_texts(missing_texts)
        for idx, vec in zip(missing_indices, new_vecs):
            corpus[idx]["embedding"] = vec
            generated_embeddings.append(
                {
                    "sourceType": corpus[idx].get("sourceType", "document"),
                    "docId": corpus[idx].get("docId", ""),
                    "chunkIndex": corpus[idx].get("chunkIndex", 0),
                    "embedding": vec,
                }
            )

    query_vec = embed_texts([question])[0]
    vectors = [c.get("embedding") or [] for c in corpus]
    sims = cosine_similarities(query_vec, vectors)

    ranked_indices = np.argsort(-sims)
    top_k = min(5 if mode in ("summary", "quiz") else 4, len(corpus))
    top_chunks = []
    for idx in ranked_indices[:top_k]:
        score = float(sims[idx])
        item = dict(corpus[idx])
        item["similarity"] = score
        top_chunks.append(item)

    best_sim = top_chunks[0]["similarity"] if top_chunks else 0.0

    # Strict similarity + topic-word gate for factual Q&A so off-topic questions are rejected
    if mode == "answer":
        q_words = [
            w for w in re.findall(r"[a-z0-9]+", question.lower())
            if len(w) > 2 and w not in STOPWORDS
        ]
        combined_top = " ".join(c["text"].lower() for c in top_chunks)
        word_hits = sum(1 for w in q_words if re.search(rf"\b{re.escape(w)}\b", combined_top))
        word_cov = (word_hits / len(q_words)) if q_words else 1.0

        if best_sim < 0.48 or (best_sim < 0.65 and word_cov < 0.55):
            return {
                "answer": (
                    "This information is not available in your uploaded study materials. "
                    "Please upload a document covering this topic or rephrase your question using terms from your files."
                ),
                "citations": [],
                "generatedEmbeddings": generated_embeddings,
            }

    context_block = "\n\n".join(
        f'From "{c["docTitle"]}":\n{c["text"]}' for c in top_chunks
    )

    if mode == "quiz":
        directive = (
            "Create 3 concise study review questions with clear answers using ONLY the provided study material. "
            "Format each clearly as Q1, Q2, Q3 with its Answer. Do not output bracketed citation numbers like [1]."
        )
    elif mode == "summary":
        directive = (
            "Provide a clean, well-structured bulleted study summary using ONLY the provided study material. "
            "Do not output bracketed citation numbers like [1]."
        )
    else:
        directive = (
            "You answer student questions using ONLY the context provided below. "
            'If the answer is not in the context, respond with exactly: "This information is not available in your uploaded study materials." '
            "Keep answers clear, accurate, and concise. Do NOT include bracketed source numbers like [1] or [Source 1]."
        )

    try:
        response = generate_with_fallback(
            contents=f"Context:\n{context_block}\n\nQuestion: {question}",
            system_instruction=directive,
            temperature=0.2,
        )
        answer = (response.text or "").strip()
    except Exception:
        answer = extractive_fallback(question, mode, top_chunks)
    if not answer or "not available in your uploaded study materials" in answer.lower():
        return {
            "answer": (
                "This information is not available in your uploaded study materials. "
                "Please upload a document covering this topic or rephrase your question using terms from your files."
            ),
            "citations": [],
            "generatedEmbeddings": generated_embeddings,
        }

    # Deduplicate source document pills cleanly
    unique_sources = []
    seen_titles = set()
    for c in top_chunks:
        title = c["docTitle"]
        if title not in seen_titles:
            seen_titles.add(title)
            snippet = c["text"]
            if len(snippet) > 220:
                snippet = snippet[:217] + "..."
            unique_sources.append(
                {
                    "docId": c.get("docId", ""),
                    "docTitle": title,
                    "snippet": snippet,
                    "sourceType": c.get("sourceType", "document"),
                }
            )

    return {
        "answer": answer,
        "citations": unique_sources,
        "generatedEmbeddings": generated_embeddings,
    }


def main():
    try:
        raw_in = sys.stdin.read()
        if not raw_in.strip():
            out = {"error": "Empty input"}
        else:
            req = json.loads(raw_in)
            action = req.get("action")

            if action == "ingest":
                out = handle_ingest(req)
            elif action == "embed":
                out = handle_embed(req)
            elif action == "ask":
                out = handle_ask(req)
            else:
                out = {"error": f"Unknown action: {action}"}
    except Exception as exc:
        out = {"error": f"Study Assistant could not process the request: {exc}"}

    sys.stdout.write("\n__LUMINA_JSON_START__\n")
    sys.stdout.write(json.dumps(out))
    sys.stdout.write("\n__LUMINA_JSON_END__\n")
    sys.stdout.flush()


if __name__ == "__main__":
    main()
