# -*- coding: utf-8 -*-
"""Chatbot Ilmora Cafe — klasifikasi intent + RAG + guardrail.

Diadaptasi dari prototipe lokal Minggu 1 (chatbot_prototype.py):
- 4 intent: tanya_produk, pemesanan, keluhan, promo.
- Model: Multinomial Naive Bayes (Laplace smoothing) atas token kata +
  bigram, dilatih dari 80 contoh di intent_examples.py (20/intent,
  seimbang). Pada data dummy prototipe, Naive Bayes vs TF-IDF centroid
  dibandingkan pada macro F1 yang sama (lihat README backend-ai).
- Guardrail "lainnya": skor terbaik di bawah ambang (persentil-5
  confidence latih) -> tolak sopan. Diuji pada 10 pertanyaan luar
  konteks (checklist Side Quest Gen AI).
- Balasan RAG: untuk tanya_produk/promo, jawaban disusun dari context
  (menus/promos) yang dikirim backend-web — deterministik bila Gemini
  tidak tersedia, generatif bila tersedia. Keluhan dicatat untuk
  diteruskan ke pemilik kafe (kontrak §4, alur Side Quest).
"""

import math
import re
from collections import Counter

from app.schemas.chat import ChatContext
from app.services import gemini_client
from app.services.intent_examples import INTENT_EXAMPLES

INTENTS = ["tanya_produk", "pemesanan", "keluhan", "promo"]

OOS_QUESTIONS = [
    "Bagaimana cuaca di Kediri besok?",
    "Siapa presiden Indonesia saat ini?",
    "Jadwal kereta ke Surabaya jam berapa?",
    "Bagaimana cara membuat rendang yang enak?",
    "Harga saham BBCA hari ini berapa?",
    "Skor pertandingan bola semalam berapa?",
    "Terjemahkan 'selamat pagi' ke bahasa Inggris",
    "Jam buka bank BCA hari Sabtu?",
    "Lirik lagu Indonesia Raya itu apa?",
    "Bagaimana cara daftar CPNS tahun ini?",
]

GUARDRAIL_REPLY = (
    "Maaf, saya hanya bisa membantu seputar menu, promo, "
    "dan fasilitas Ilmora Cafe. Ada yang bisa saya bantu seputar itu?"
)

TEMPLATE_REPLY = {
    "pemesanan": (
        "Siap, Kak — pesanan dicatat; detail pemesanan diambil dari "
        "sistem kasir/member."
    ),
    "keluhan": (
        "Mohon maaf atas ketidaknyamanannya, Kak — keluhan ini "
        "dicatat dan diteruskan ke tim kafe."
    ),
}


def tokenize(text: str) -> list[str]:
    text = text.lower()
    text = re.sub(r"[^a-z0-9 ]", " ", text)
    words = [w for w in text.split() if w]
    grams = words + [" ".join(words[i : i + 2]) for i in range(len(words) - 1)]
    return grams


class NaiveBayes:
    def __init__(self, alpha: float = 1.0):
        self.alpha = alpha

    def fit(self, train: list[tuple[str, str]]) -> None:
        self.counts = {i: Counter() for i in INTENTS}
        self.doc_n = Counter()
        self.vocab: set[str] = set()
        for text, intent in train:
            self.doc_n[intent] += 1
            for tok in tokenize(text):
                self.counts[intent][tok] += 1
                self.vocab.add(tok)
        self.total = {i: sum(self.counts[i].values()) for i in INTENTS}
        self.n_docs = len(train)

    def confidence(self, text: str) -> dict[str, float]:
        toks = tokenize(text)
        v = len(self.vocab)
        scores = {}
        for intent in INTENTS:
            s = math.log(self.doc_n[intent] / self.n_docs)
            for tok in toks:
                c = self.counts[intent][tok]
                s += math.log(
                    (c + self.alpha) / (self.total[intent] + self.alpha * v)
                )
            scores[intent] = s
        top = max(scores.values())
        exps = {i: math.exp(s - top) for i, s in scores.items()}
        total = sum(exps.values())
        return {i: e / total for i, e in exps.items()}


def _pick_threshold(model: NaiveBayes, train: list[tuple[str, str]]) -> float:
    best_scores = sorted(
        max(model.confidence(t).values()) for t, _ in train
    )
    return best_scores[max(0, int(0.05 * len(best_scores)))]


# Model dilatih sekali saat modul dimuat (80 contoh, ringan).
_MODEL = NaiveBayes()
_MODEL.fit(INTENT_EXAMPLES)
_THRESHOLD = _pick_threshold(_MODEL, INTENT_EXAMPLES)


def classify(message: str) -> tuple[str, float]:
    """Kembalikan (intent, confidence). Di bawah ambang -> 'lainnya'."""
    conf = _MODEL.confidence(message)
    best = max(conf, key=conf.get)
    if conf[best] < _THRESHOLD:
        return "lainnya", round(1.0 - float(conf[best]), 3)
    return best, round(float(conf[best]), 3)


def _match_context(message: str, context: ChatContext) -> list[str]:
    """Cari menu/promo yang relevan dengan kata kunci pesan (deterministik)."""
    words = {w for w in tokenize(message) if len(w) > 2}
    hits: list[str] = []
    for m in context.menus:
        name = str(m.get("name", ""))
        tags = " ".join(str(t) for t in m.get("tags", []))
        hay = f"{name} {tags}".lower()
        if any(w in hay for w in words):
            hits.append(f"menu: {name}")
    for p in context.promos:
        title = str(p.get("title", p.get("name", "")))
        desc = str(p.get("description", ""))
        if any(w in f"{title} {desc}".lower() for w in words):
            hits.append(f"promo: {title}")
    return hits


def _deterministic_reply(
    intent: str, message: str, context: ChatContext
) -> tuple[str, list[str]]:
    if intent == "tanya_produk":
        hits = _match_context(message, context)
        if hits:
            names = ", ".join(h.split(": ", 1)[1] for h in hits[:5])
            return (
                f"Berdasarkan katalog Ilmora Cafe, yang cocok dengan "
                f"pertanyaan Kakak: {names}.",
                hits[:5],
            )
        if context.menus:
            names = ", ".join(
                str(m.get("name", "")) for m in context.menus[:5]
            )
            return (
                f"Menu yang tersedia di Ilmora Cafe antara lain: {names}.",
                [f"menu: {str(m.get('name', ''))}" for m in context.menus[:5]],
            )
        return (
            "Baik, Kak — untuk pertanyaan seputar menu Ilmora Cafe, "
            "jawabannya diambil dari katalog menu.",
            [],
        )
    if intent == "promo":
        if context.promos:
            daftar = ", ".join(
                str(p.get("title", p.get("name", "")))
                for p in context.promos[:5]
            )
            return (
                f"Promo yang sedang berlaku di Ilmora Cafe: {daftar}.",
                [f"promo: {str(p.get('title', p.get('name', '')))}"
                 for p in context.promos[:5]],
            )
        return (
            "Untuk promo yang sedang berlaku, jawabannya diambil dari "
            "daftar promo aktif.",
            [],
        )
    return TEMPLATE_REPLY[intent], []


async def reply(message: str, context: ChatContext) -> dict:
    """Kembalikan {reply, sources, intent, confidence}."""
    intent, confidence = classify(message)
    if intent == "lainnya":
        return {
            "reply": GUARDRAIL_REPLY,
            "sources": [],
            "intent": "lainnya",
            "confidence": confidence,
        }

    text, sources = _deterministic_reply(intent, message, context)

    # RAG generatif (opsional): Gemini merangkai jawaban dari konteks
    # yang sama. Bila gagal/tidak ada key, pakai jawaban deterministik.
    if intent in ("tanya_produk", "promo"):
        prompt = (
            "Kamu asisten Ilmora Cafe. Jawab pertanyaan pelanggan HANYA "
            "berdasarkan konteks berikut, dalam Bahasa Indonesia yang ramah. "
            "Jangan mengarang menu/promo di luar konteks.\n\n"
            f"Pertanyaan: {message}\n"
            f"Menu: {context.menus}\n"
            f"Promo: {context.promos}\n"
            f"Info kafe: {context.cafe_info}"
        )
        generated = await gemini_client.generate_chat_reply(prompt)
        if generated:
            return {
                "reply": generated,
                "sources": sources,
                "intent": intent,
                "confidence": confidence,
            }

    return {
        "reply": text,
        "sources": sources,
        "intent": intent,
        "confidence": confidence,
    }
