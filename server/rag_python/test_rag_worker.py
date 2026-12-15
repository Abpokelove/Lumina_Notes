import math
import os
import unittest
from types import SimpleNamespace
from unittest.mock import patch

import numpy as np

os.environ.setdefault("GEMINI_API_KEY", "test-key-for-offline-unit-tests")

import rag_worker


def vector_with_cosine(score: float) -> list[float]:
    vector = [0.0] * rag_worker.DIMENSIONS
    vector[0] = score
    vector[1] = math.sqrt(max(0.0, 1.0 - (score * score)))
    return vector


QUERY_VECTOR = [1.0] + ([0.0] * (rag_worker.DIMENSIONS - 1))


class RagRetrievalTests(unittest.TestCase):
    def test_term_normalization_preserves_non_plural_science_terms(self):
        self.assertEqual(rag_worker.normalize_term("analysis"), "analysis")
        self.assertEqual(rag_worker.normalize_term("photosynthesis"), "photosynthesis")

    def test_chunking_preserves_word_boundaries_and_size(self):
        text = " ".join(
            [
                "Photosynthesis converts light energy into chemical energy.",
                "Chlorophyll absorbs light in plant cells.",
                "Glucose stores the resulting energy for later use.",
            ]
            * 12
        )

        chunks = rag_worker.chunk_text(text, size=260, overlap=45)

        self.assertGreater(len(chunks), 2)
        self.assertTrue(all(len(chunk) <= 260 for chunk in chunks))
        self.assertTrue(all(not chunk.startswith("ynthesis") for chunk in chunks))

    def test_lexical_retrieval_normalizes_inflections_and_irregular_terms(self):
        corpus = [
            {
                "docTitle": "Cell Biology",
                "text": "A mitochondrion produces ATP through cellular respiration.",
            },
            {
                "docTitle": "World History",
                "text": "The treaty ended the conflict between the neighboring states.",
            },
        ]

        scores = rag_worker.lexical_relevance_scores(
            "What role do mitochondria play in cells?", corpus
        )

        self.assertGreater(float(scores[0]), 0.45)
        self.assertEqual(float(scores[1]), 0.0)

    def test_relevance_gate_rejects_weak_unrelated_context(self):
        semantic = np.asarray([0.43, 0.41, 0.40, 0.39], dtype=np.float32)
        lexical = np.zeros(4, dtype=np.float32)

        self.assertFalse(
            rag_worker.context_is_relevant(
                "What is the capital of France?", semantic, lexical
            )
        )

    def test_relevance_gate_accepts_semantic_paraphrase(self):
        semantic = np.asarray([0.62, 0.31], dtype=np.float32)
        lexical = np.zeros(2, dtype=np.float32)

        self.assertTrue(
            rag_worker.context_is_relevant(
                "How is nourishment produced from solar radiation?",
                semantic,
                lexical,
            )
        )

    def test_relevance_gate_accepts_exact_topic_with_modest_embedding(self):
        semantic = np.asarray([0.22], dtype=np.float32)
        lexical = np.asarray([1.0], dtype=np.float32)

        self.assertTrue(
            rag_worker.context_is_relevant(
                "Explain osmosis", semantic, lexical
            )
        )

    @patch("rag_worker.generate_with_fallback")
    @patch("rag_worker.embed_texts")
    def test_handle_ask_answers_supported_legacy_content(
        self, mock_embed, mock_generate
    ):
        mock_embed.return_value = [QUERY_VECTOR]
        mock_generate.return_value = SimpleNamespace(
            text="Osmosis is the movement of water across a selectively permeable membrane."
        )
        payload = {
            "action": "ask",
            "question": "Explain osmosis",
            "mode": "answer",
            "chunks": [
                {
                    "sourceType": "document",
                    "docId": "doc-1",
                    "docTitle": "Cell Transport",
                    "chunkIndex": 0,
                    "text": "Osmosis is the movement of water across a selectively permeable membrane.",
                    "embedding": vector_with_cosine(0.28),
                    "embeddingVersion": "",
                }
            ],
        }

        result = rag_worker.handle_ask(payload)

        self.assertIn("movement of water", result["answer"])
        self.assertEqual(result["citations"][0]["docTitle"], "Cell Transport")
        mock_generate.assert_called_once()

    @patch("rag_worker.generate_with_fallback")
    @patch("rag_worker.embed_texts")
    def test_handle_ask_rejects_unrelated_question_before_generation(
        self, mock_embed, mock_generate
    ):
        mock_embed.return_value = [QUERY_VECTOR]
        payload = {
            "action": "ask",
            "question": "What is the capital of France?",
            "mode": "answer",
            "chunks": [
                {
                    "sourceType": "document",
                    "docId": f"doc-{idx}",
                    "docTitle": "Cell Biology",
                    "chunkIndex": idx,
                    "text": text,
                    "embedding": vector_with_cosine(score),
                    "embeddingVersion": "",
                }
                for idx, (score, text) in enumerate(
                    [
                        (0.43, "Mitochondria produce ATP in cells."),
                        (0.41, "Ribosomes synthesize proteins."),
                        (0.40, "The nucleus stores genetic material."),
                        (0.39, "Cell membranes regulate transport."),
                    ]
                )
            ],
        }

        result = rag_worker.handle_ask(payload)

        self.assertIn("not available", result["answer"].lower())
        self.assertEqual(result["citations"], [])
        mock_generate.assert_not_called()

    @patch("rag_worker.generate_with_fallback")
    @patch("rag_worker.embed_texts")
    def test_summary_uses_representative_content_without_query_embedding(
        self, mock_embed, mock_generate
    ):
        mock_generate.return_value = SimpleNamespace(
            text="• Photosynthesis stores light energy as chemical energy."
        )
        payload = {
            "action": "ask",
            "question": "Summarize this material",
            "mode": "summary",
            "chunks": [
                {
                    "sourceType": "document",
                    "docId": "doc-1",
                    "docTitle": "Plant Biology",
                    "chunkIndex": 0,
                    "text": "Photosynthesis stores light energy as chemical energy.",
                    "embedding": [],
                    "embeddingVersion": "",
                }
            ],
        }

        result = rag_worker.handle_ask(payload)

        self.assertIn("Photosynthesis", result["answer"])
        mock_embed.assert_not_called()
        mock_generate.assert_called_once()

    def test_insufficient_context_marker_is_normalized(self):
        self.assertTrue(
            rag_worker.answer_reports_insufficient_context("INSUFFICIENT_CONTEXT")
        )
        self.assertFalse(
            rag_worker.answer_reports_insufficient_context(
                "The supplied passage directly explains the concept."
            )
        )


if __name__ == "__main__":
    unittest.main()
