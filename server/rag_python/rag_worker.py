"""
Lumina StudyDesk — Python RAG Worker using official `google-genai` SDK.
Implements the 4 RAG steps:
  1. CHUNK  (sentence-aware, size=900, overlap=140)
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
EMBEDDING_VERSION = "gemini-embedding-2-retrieval-v1"
RETRIEVAL_DOCUMENT_TASK = "RETRIEVAL_DOCUMENT"
RETRIEVAL_QUERY_TASK = "RETRIEVAL_QUERY"
INSUFFICIENT_CONTEXT_MARKER = "INSUFFICIENT_CONTEXT"
NOT_AVAILABLE_MESSAGE = (
    "This information is not available in your uploaded study materials. "
    "Please upload a document covering this topic or rephrase your question using terms from your files."
)

# These values intentionally reject only when both semantic and lexical evidence are weak.
# Gemini embedding score distributions vary by subject, so a single high cosine cutoff is brittle.
MIN_SEMANTIC_WITH_LEXICAL = 0.25
MIN_LEXICAL_SUPPORT = 0.16
STRONG_LEXICAL_SUPPORT = 0.50
STRONG_SEMANTIC_SUPPORT = 0.58
MIN_SEMANTIC_LIFT_SCORE = 0.38
MIN_SEMANTIC_LIFT = 0.07

STOPWORDS = {
    "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "how",
    "in", "is", "it", "of", "on", "or", "that", "the", "this", "to", "was",
    "what", "when", "where", "which", "who", "why", "with", "explain", "define",
    "describe", "tell", "me", "about", "does", "do", "can", "could",
    "give", "please", "using", "material", "materials", "document", "documents",
    "note", "notes", "study", "work", "works", "role", "purpose", "function",
    "concept", "concepts", "main", "key", "list", "summarize", "summary",
    "generate", "question", "questions", "answer", "answers",
}

IRREGULAR_TERMS = {
    "analyses": "analysis",
    "bacteria": "bacterium",
    "children": "child",
    "criteria": "criterion",
    "indices": "index",
    "matrices": "matrix",
    "mitochondria": "mitochondrion",
    "phenomena": "phenomenon",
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


def normalize_term(term: str) -> str:
    """Apply conservative normalization for lexical retrieval without extra NLP dependencies."""
    word = term.lower().strip()
    if word in IRREGULAR_TERMS:
        return IRREGULAR_TERMS[word]
    if len(word) > 5 and word.endswith("ies"):
        return f"{word[:-3]}y"
    if len(word) > 5 and word.endswith("ing"):
        root = word[:-3]
        if len(root) > 3 and root[-1:] == root[-2:-1]:
            root = root[:-1]
        return root
    if len(word) > 4 and word.endswith("ed"):
        root = word[:-2]
        if len(root) > 3 and root[-1:] == root[-2:-1]:
            root = root[:-1]
        return root
    if len(word) > 4 and word.endswith("es"):
        return word[:-2]
    if len(word) > 3 and word.endswith("s") and not word.endswith(("ss", "is", "us")):
        return word[:-1]
    return word


def content_terms(text: str) -> list[str]:
    terms = []
    for raw in re.findall(r"[a-z0-9]+", text.lower()):
        normalized = normalize_term(raw)
        if len(normalized) >= 2 and normalized not in STOPWORDS:
            terms.append(normalized)
    return terms


def _split_long_unit(text: str, size: int) -> list[str]:
    """Split oversized prose at word boundaries instead of cutting words in half."""
    words = text.split()
    if not words:
        return []
    pieces: list[str] = []
    current: list[str] = []
    current_len = 0
    for word in words:
        added = len(word) + (1 if current else 0)
        if current and current_len + added > size:
            pieces.append(" ".join(current))
            current = [word]
            current_len = len(word)
        else:
            current.append(word)
            current_len += added
    if current:
        pieces.append(" ".join(current))
    return pieces


def _overlap_tail(text: str, overlap: int) -> str:
    if overlap <= 0 or len(text) <= overlap:
        return text if overlap > 0 else ""
    tail = text[-overlap:]
    first_space = tail.find(" ")
    return tail[first_space + 1 :].strip() if first_space >= 0 else tail.strip()


# ---------- STEP 1: CHUNK ----------
def chunk_text(text: str, size: int = 900, overlap: int = 140) -> list[str]:
    cleaned = clean_text(text)
    if not cleaned:
        return []

    paragraphs = [p.strip() for p in re.split(r"\n\s*\n", cleaned) if p.strip()]
    units: list[str] = []
    for para in paragraphs:
        if len(para) <= size:
            units.append(para)
        else:
            sentences = [
                sentence.strip()
                for sentence in re.split(r"(?<=[.!?])\s+|\n+", para)
                if sentence.strip()
            ]
            for sentence in sentences:
                units.extend(
                    [sentence]
                    if len(sentence) <= size
                    else _split_long_unit(sentence, size)
                )

    chunks: list[str] = []
    current = ""
    for unit in units:
        candidate = f"{current}\n\n{unit}" if current else unit
        if len(candidate) <= size:
            current = candidate
            continue

        if current:
            chunks.append(current)
        tail = _overlap_tail(current, overlap) if current else ""
        candidate = f"{tail}\n\n{unit}" if tail else unit
        current = candidate if len(candidate) <= size else unit

    if current:
        chunks.append(current)

    return chunks


# ---------- STEP 2: EMBED ----------
def embed_texts(texts: list[str], task_type: str | None = None) -> list[list[float]]:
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
                    config=types.EmbedContentConfig(
                        output_dimensionality=DIMENSIONS,
                        task_type=task_type,
                    ),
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
    embedding_inputs = [f"{file_name}\n{piece}" for piece in pieces]
    vectors = embed_texts(embedding_inputs, task_type=RETRIEVAL_DOCUMENT_TASK)

    chunks = []
    for idx, piece in enumerate(pieces):
        chunks.append(
            {
                "index": idx,
                "text": piece,
                "wordCount": len(piece.split()),
                "embedding": vectors[idx],
                "embeddingVersion": EMBEDDING_VERSION,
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
    task_type = payload.get("taskType") or RETRIEVAL_DOCUMENT_TASK
    vectors = embed_texts(texts, task_type=task_type)
    return {
        "embeddings": vectors,
        "embeddingVersion": EMBEDDING_VERSION if task_type == RETRIEVAL_DOCUMENT_TASK else "",
    }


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


def lexical_relevance_scores(question: str, corpus: list[dict]) -> np.ndarray:
    """Return an IDF-weighted query-term coverage score for every corpus item."""
    query_terms = list(dict.fromkeys(content_terms(question)))
    if not query_terms or not corpus:
        return np.zeros(len(corpus), dtype=np.float32)

    corpus_term_sets = [
        set(content_terms(f"{item.get('docTitle', '')} {item.get('text', '')}"))
        for item in corpus
    ]
    total_docs = len(corpus_term_sets)
    term_weights: dict[str, float] = {}
    for term in query_terms:
        doc_frequency = sum(1 for terms in corpus_term_sets if term in terms)
        term_weights[term] = float(np.log((total_docs + 1) / (doc_frequency + 0.5)) + 1.0)

    total_weight = sum(term_weights.values()) or 1.0
    scores = np.zeros(total_docs, dtype=np.float32)
    for idx, terms in enumerate(corpus_term_sets):
        matched_weight = sum(weight for term, weight in term_weights.items() if term in terms)
        scores[idx] = min(1.0, matched_weight / total_weight)
    return scores


def semantic_score_lift(scores: np.ndarray) -> float:
    if len(scores) < 4:
        return 0.0
    ordered = np.sort(scores)[::-1]
    comparison_pool = ordered[1 : min(len(ordered), 9)]
    baseline = float(np.median(comparison_pool)) if len(comparison_pool) else 0.0
    return max(0.0, float(ordered[0]) - baseline)


def context_is_relevant(
    question: str,
    semantic_scores: np.ndarray,
    lexical_scores: np.ndarray,
) -> bool:
    """Reject only when the retrieved context has no dependable support for the question."""
    if not content_terms(question) or len(semantic_scores) == 0:
        return False

    best_semantic = max(0.0, float(np.max(semantic_scores)))
    best_lexical = max(0.0, float(np.max(lexical_scores))) if len(lexical_scores) else 0.0
    lift = semantic_score_lift(semantic_scores)

    if best_lexical >= STRONG_LEXICAL_SUPPORT:
        return True
    if best_semantic >= STRONG_SEMANTIC_SUPPORT:
        return True
    if best_semantic >= MIN_SEMANTIC_WITH_LEXICAL and best_lexical >= MIN_LEXICAL_SUPPORT:
        return True
    if best_semantic >= MIN_SEMANTIC_LIFT_SCORE and lift >= MIN_SEMANTIC_LIFT:
        return True
    return False


def _term_jaccard(left: str, right: str) -> float:
    left_terms = set(content_terms(left))
    right_terms = set(content_terms(right))
    if not left_terms or not right_terms:
        return 0.0
    return len(left_terms & right_terms) / len(left_terms | right_terms)


def select_answer_chunks(
    corpus: list[dict],
    semantic_scores: np.ndarray,
    lexical_scores: np.ndarray,
    limit: int = 6,
) -> list[dict]:
    semantic_component = np.clip(semantic_scores, 0.0, 1.0)
    hybrid_scores = (semantic_component * 0.78) + (lexical_scores * 0.22)
    ranked_indices = np.argsort(-hybrid_scores)
    selected: list[dict] = []

    for raw_idx in ranked_indices:
        idx = int(raw_idx)
        item = dict(corpus[idx])
        item["similarity"] = float(semantic_scores[idx])
        item["lexicalScore"] = float(lexical_scores[idx])
        item["retrievalScore"] = float(hybrid_scores[idx])
        if any(_term_jaccard(item.get("text", ""), prior.get("text", "")) > 0.88 for prior in selected):
            continue
        selected.append(item)
        if len(selected) >= min(limit, len(corpus)):
            break

    return selected


def select_representative_chunks(corpus: list[dict], limit: int = 10) -> list[dict]:
    """Balance summaries and quizzes across sources instead of ranking a generic prompt."""
    groups: dict[str, list[dict]] = {}
    for item in corpus:
        key = str(item.get("docId") or item.get("docTitle") or "unknown")
        groups.setdefault(key, []).append(item)

    queues: list[list[dict]] = []
    for items in groups.values():
        ordered = sorted(items, key=lambda item: int(item.get("chunkIndex", 0)))
        if len(ordered) <= 3:
            queues.append(ordered)
            continue
        positions = list(dict.fromkeys([0, len(ordered) // 2, len(ordered) - 1]))
        sampled = [ordered[pos] for pos in positions]
        sampled.extend(item for idx, item in enumerate(ordered) if idx not in positions)
        queues.append(sampled)

    selected: list[dict] = []
    while queues and len(selected) < min(limit, len(corpus)):
        next_queues: list[list[dict]] = []
        for queue in queues:
            if queue and len(selected) < limit:
                item = dict(queue.pop(0))
                item["similarity"] = 0.0
                item["lexicalScore"] = 0.0
                item["retrievalScore"] = 0.0
                selected.append(item)
            if queue:
                next_queues.append(queue)
        queues = next_queues
    return selected


def extractive_fallback(question: str, mode: str, top_chunks: list[dict]) -> str:
    """Cleanly summarizes retrieved chunks if all remote LLM models are temporarily overloaded."""
    q_words = set(content_terms(question))
    scored_lines = []
    for rank, chunk in enumerate(top_chunks):
        units = [
            u.strip()
            for u in re.split(r"(?<=[.!?])\s+|\n+", chunk.get("text", ""))
            if len(u.strip()) > 20
        ]
        for u in units:
            u_words = set(content_terms(u))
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


def answer_reports_insufficient_context(answer: str) -> bool:
    normalized = re.sub(r"[^A-Z_ ]+", " ", (answer or "").upper())
    phrases = (
        INSUFFICIENT_CONTEXT_MARKER,
        "INSUFFICIENT CONTEXT",
        "NOT AVAILABLE IN YOUR UPLOADED STUDY MATERIALS",
        "NOT ENOUGH INFORMATION IN THE PROVIDED CONTEXT",
    )
    return not (answer or "").strip() or any(phrase in normalized for phrase in phrases)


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

    # Embed content that has no usable vector. Existing generic embeddings remain valid and
    # use a matching generic query vector; new content uses retrieval-specific task types.
    missing_indices = (
        [
            i for i, c in enumerate(corpus)
            if not isinstance(c.get("embedding"), list)
            or len(c.get("embedding")) != DIMENSIONS
        ]
        if mode == "answer"
        else []
    )
    generated_embeddings = []
    if missing_indices:
        missing_texts = [
            f"{corpus[i].get('docTitle', '')}\n{corpus[i].get('text', '')}"
            for i in missing_indices
        ]
        new_vecs = embed_texts(missing_texts, task_type=RETRIEVAL_DOCUMENT_TASK)
        for idx, vec in zip(missing_indices, new_vecs):
            corpus[idx]["embedding"] = vec
            corpus[idx]["embeddingVersion"] = EMBEDDING_VERSION
            generated_embeddings.append(
                {
                    "sourceType": corpus[idx].get("sourceType", "document"),
                    "docId": corpus[idx].get("docId", ""),
                    "chunkIndex": corpus[idx].get("chunkIndex", 0),
                    "embedding": vec,
                    "embeddingVersion": EMBEDDING_VERSION,
                }
            )

    if mode == "answer":
        has_retrieval_embeddings = any(
            item.get("embeddingVersion") == EMBEDDING_VERSION for item in corpus
        )
        has_legacy_embeddings = any(
            item.get("embeddingVersion") != EMBEDDING_VERSION for item in corpus
        )
        retrieval_query_vec = (
            embed_texts([question], task_type=RETRIEVAL_QUERY_TASK)[0]
            if has_retrieval_embeddings
            else None
        )
        legacy_query_vec = embed_texts([question])[0] if has_legacy_embeddings else None

        sims = np.zeros(len(corpus), dtype=np.float32)
        for idx, item in enumerate(corpus):
            query_vec = (
                retrieval_query_vec
                if item.get("embeddingVersion") == EMBEDDING_VERSION
                else legacy_query_vec
            )
            if query_vec is not None:
                sims[idx] = cosine_similarities(query_vec, [item.get("embedding") or []])[0]

        lexical_scores = lexical_relevance_scores(question, corpus)
        if not context_is_relevant(question, sims, lexical_scores):
            return {
                "answer": NOT_AVAILABLE_MESSAGE,
                "citations": [],
                "generatedEmbeddings": generated_embeddings,
            }
        top_chunks = select_answer_chunks(corpus, sims, lexical_scores, limit=6)
    else:
        top_chunks = select_representative_chunks(
            corpus,
            limit=10 if mode == "summary" else 8,
        )

    context_block = "\n\n".join(
        f'[Study source {idx + 1}: "{c.get("docTitle", "Untitled")}"]\n{c.get("text", "")}'
        for idx, c in enumerate(top_chunks)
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
            "You are a closed-book study assistant. Use ONLY the text inside <study_context>; "
            "never use general knowledge or assumptions. First decide whether the context directly "
            "states or clearly implies enough evidence to answer the student's question. If it does not, "
            f"output exactly {INSUFFICIENT_CONTEXT_MARKER} and nothing else. If it does, answer clearly "
            "and concisely, and ensure every factual claim is supported by the supplied context. "
            "Do not include bracketed source numbers such as [1] or [Source 1]."
        )

    try:
        response = generate_with_fallback(
            contents=(
                f"<study_context>\n{context_block}\n</study_context>\n\n"
                f"<student_request>\n{question}\n</student_request>"
            ),
            system_instruction=directive,
            temperature=0.2,
        )
        answer = (response.text or "").strip()
    except Exception:
        answer = extractive_fallback(question, mode, top_chunks)
    if answer_reports_insufficient_context(answer):
        return {
            "answer": NOT_AVAILABLE_MESSAGE,
            "citations": [],
            "generatedEmbeddings": generated_embeddings,
        }

    # Deduplicate source document pills cleanly
    unique_sources = []
    seen_titles = set()
    best_retrieval_score = max(
        (float(chunk.get("retrievalScore", 0.0)) for chunk in top_chunks),
        default=0.0,
    )
    for c in top_chunks:
        if (
            mode == "answer"
            and best_retrieval_score > 0.0
            and float(c.get("retrievalScore", 0.0)) < best_retrieval_score * 0.60
        ):
            continue
        title = c.get("docTitle", "Untitled")
        if title not in seen_titles:
            seen_titles.add(title)
            snippet = c.get("text", "")
            if len(snippet) > 220:
                snippet = snippet[:217] + "..."
            unique_sources.append(
                {
                    "docId": c.get("docId", ""),
                    "docTitle": title,
                    "snippet": snippet,
                    "sourceType": c.get("sourceType", "document"),
                    "chunkIndex": c.get("chunkIndex", 0),
                    "score": round(float(c.get("retrievalScore", 0.0)), 4),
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
