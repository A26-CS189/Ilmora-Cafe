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

import difflib
import math
import re
from collections import Counter

from app.schemas.chat import ChatContext
from app.services import gemini_client
from app.services.intent_examples import INTENT_EXAMPLES

INTENTS = ["tanya_produk", "pemesanan", "keluhan", "promo", "rekomendasi"]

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
            s = math.log((self.doc_n[intent] + 1) / (self.n_docs + len(INTENTS)))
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



_REC_PATTERNS = [
    r"rekomendasi", r"saran", r"menu yang cocok", r"yang cocok untuk",
    r"bingung.*(pilih|pesan|menu)", r"enaknya (apa|pesan|minum|makan)",
    r"(pengen|ingin|mau|lagi pengen).*(minum|makan|ngopi|menu|kopi|teh|pastry|camilan)",
    r"(minuman|makanan|menu).*(manis|pahit|creamy|segar|dingin|panas|murah|kuat)",
    r"(manis|pahit|creamy|segar).*(minuman|menu|kopi)",
    r"tanpa kopi", r"tidak (suka|mau) kopi", r"teman ngopi",
    r"untuk (begadang|belajar|nugas|kerja)", r"yang (murah|segar|creamy|pahit|manis)",
]

def _is_recommendation(message: str) -> bool:
    low = message.lower()
    return any(re.search(pat, low) for pat in _REC_PATTERNS)

_TASTE = [
    # (kata pemicu, kata menu yang cocok, alasan)
    (["tidak terlalu manis", "kurang manis", "nggak manis", "gak manis", "tanpa gula"],
     ["americano", "tubruk", "v60", "vietnam", "cappuccino", "jasmine"],
     "tidak terlalu manis"),
    (["manis"], ["kopi susu", "caramel", "hazelnut", "red velvet", "chocolate", "lychee", "aren", "mocha", "danish"],
     "manis dan lembut"),
    (["pahit", "kuat", "strong", "begadang", "belajar", "nugas", "melek"],
     ["americano", "tubruk", "v60", "vietnam drip", "cappuccino"],
     "kopinya terasa kuat"),
    (["creamy", "lembut", "susu"], ["coffee latte", "cappuccino", "kopi susu", "avocado", "red velvet", "chocolate", "croissant"],
     "creamy"),
    (["segar", "fresh", "haus"], ["lychee", "jasmine", "green tea", "matcha", "avocado", "americano"],
     "segar"),
    (["tanpa kopi", "tidak suka kopi", "nggak suka kopi", "non coffee", "non-coffee"],
     ["jasmine", "lychee", "green tea", "matcha", "chocolate", "red velvet", "avocado"],
     "tanpa kopi"),
    (["teh"], ["jasmine tea", "lychee tea", "green tea"], "berbasis teh"),
    (["matcha"], ["matcha", "green tea"], "matcha"),
    (["cokelat", "coklat", "chocolate"], ["chocolate", "mocha", "red velvet"], "cokelat"),
    (["pastry", "teman ngopi", "camilan", "roti", "croissant"],
     ["croissant", "danish"], "pastry teman ngopi"),
    (["dingin", "es ", "iced", "ice"], ["es kopi", "kopi susu", "ice blend", "lychee", "avocado"],
     "disajikan dingin"),
    (["panas", "hangat", "hot"], ["tubruk", "v60", "cappuccino", "coffee latte", "jasmine"],
     "enak disajikan hangat"),
]

def _fmt_rp(n) -> str:
    try:
        return "Rp" + f"{int(float(n)):,}".replace(",", ".")
    except Exception:
        return ""

_FOOD_WORDS = ["makanan", "pastry", "camilan", "cemilan", "kudapan",
               "snack", "roti", "croissant", "danish", "teman ngopi",
               "lapar", "makan"]
_DRINK_WORDS = ["minuman", "minum", "kopi", "coffee", "teh", "non-coffee",
                "non coffee"]

def _is_food_item(m) -> bool:
    cat = str(m.get("category", "")).lower()
    name = str(m.get("name", "")).lower()
    return (cat in ("pastry", "food", "makanan")
            or any(k in name for k in ("croissant", "danish", "pastry", "roti")))

def _wanted_category(low: str):
    """'makanan' / 'minuman' / None dari kalimat pelanggan.

    Kata kategori eksplisit menang atas kata selera: "menu makanan"
    harus dijawab pastry, "minuman manis creamy" harus dijawab minuman.
    "teman ngopi" adalah makanan walau menyebut ngopi.
    """
    food = any(w in low for w in _FOOD_WORDS)
    drink = any(w in low for w in _DRINK_WORDS)
    if "minuman" in low or "minum" in low:
        return "minuman"
    if food:
        return "makanan"
    if drink:
        return "minuman"
    return None

def _recommendation_reply(message: str, context: ChatContext) -> tuple[str, list[str]]:
    low = message.lower()
    menus = list(context.menus or [])
    recs = list(getattr(context, "recommendations", None) or [])
    category = _wanted_category(low)
    if category == "makanan":
        menus = [m for m in menus if _is_food_item(m)]
        recs = [r for r in recs if _is_food_item(r)]
    elif category == "minuman":
        menus = [m for m in menus if not _is_food_item(m)]
        recs = [r for r in recs if not _is_food_item(r)]
    cheap = any(w in low for w in ["murah", "hemat", "kantong", "budget"])
    scored = []
    for m in menus:
        name = str(m.get("name", ""))
        hay = f"{name} {m.get('category','')} {m.get('description','')}".lower()
        score, reasons = 0, []
        for triggers, keys, reason in _TASTE:
            if any(t in low for t in triggers) and any(k in hay for k in keys):
                score += 2
                if reason not in reasons:
                    reasons.append(reason)
        # penalti kopi bila minta tanpa kopi
        if ("tanpa kopi" in low or "tidak suka kopi" in low) and "coffee" in hay and "non" not in hay:
            score -= 5
        if cheap and m.get("price") is not None:
            score += max(0, 3 - float(m["price"]) / 10000)
        scored.append((score, m, reasons))
    scored.sort(key=lambda x: (-x[0], float(x[1].get("price") or 999999)))
    has_taste = any(any(t in low for t in triggers) for triggers, _, _ in _TASTE) or cheap
    picks = []
    if has_taste:
        picks = [(m, ", ".join(r) or "sesuai seleramu") for sc, m, r in scored if sc > 0][:3]
    if not picks and recs:
        picks = [(r, str(r.get("reason") or "rekomendasi untukmu")) for r in recs[:3]]
    if not picks:
        fallback_reason = ("pastry yang tersedia di Ilmora Cafe"
                           if category == "makanan"
                           else "menu terpopuler di Ilmora Cafe")
        picks = [(m, fallback_reason) for _, m, _ in scored[:3]]
    if not picks:
        return ("Maaf, Kak, katalog menu sedang tidak bisa saya baca. "
                "Silakan lihat halaman Rekomendasi & Katalog Menu ya.", [])
    lines = []
    for i, (m, reason) in enumerate(picks, 1):
        price = _fmt_rp(m.get("price"))
        clean_reason = str(reason or "").strip().rstrip(".")
        lines.append(f"{i}. {m.get('name','')}" + (f" ({price})" if price else "") + f" — {clean_reason}.")
    if category == "makanan":
        intro = ("Berdasarkan seleramu, ini makanan/pastry yang paling cocok di Ilmora Cafe:"
                 if has_taste else
                 "Ini rekomendasi menu makanan untukmu di Ilmora Cafe:")
    elif category == "minuman":
        intro = ("Berdasarkan seleramu, ini minuman yang paling cocok di Ilmora Cafe:"
                 if has_taste else
                 "Ini rekomendasi menu minuman untukmu di Ilmora Cafe:")
    else:
        intro = ("Berdasarkan seleramu, ini yang paling cocok di Ilmora Cafe:"
                 if has_taste else "Ini rekomendasi menu untukmu di Ilmora Cafe:")
    note = ""
    if category == "makanan":
        note = " Pilihan makanan kami saat ini memang terbatas pada pastry."
    if has_taste and scored and scored[0][0] <= 0:
        note += " Belum ada yang persis seperti seleramu, jadi ini pilihan terdekatnya."
    return (intro + "\n" + "\n".join(lines) + note +
            "\n(Demo: rekomendasi dihitung dari riwayat transaksi data sintetis.)",
            [f"menu: {m.get('name','')}" for m, _ in picks])

_PROMO_KEYWORDS = {
    "promo", "promonya", "diskon", "voucher", "cashback", "poin",
    "point", "hadiah", "bonus",
}

_MENU_KEYWORDS = {
    "menu", "minuman", "makanan", "pastry", "kopi", "coffee",
    "teh", "harga", "varian", "katalog",
}

_CORE_VOCAB = sorted(
    _PROMO_KEYWORDS
    | _MENU_KEYWORDS
    | {
        "rekomendasi", "saran", "cocok", "pesan", "order",
        "latte", "americano", "cappuccino", "espresso", "matcha",
        "croissant", "danish", "cokelat", "coklat", "manis", "pahit",
    }
)

_STOPWORDS = {
    "ada", "apa", "saja", "yang", "dan", "atau", "untuk", "dengan",
    "saya", "aku", "kak", "tanya", "mau", "ingin", "bisa", "boleh",
    "menu", "lain", "lainnya", "lagi", "dong", "nih", "yah", "itu",
}


def _normalize_typos(text: str) -> str:
    """Koreksi typo ringan pada kata kunci inti kafe sebelum klasifikasi."""
    cleaned = re.sub(r"[^a-z0-9 ]", " ", text.lower())
    out = []
    for w in cleaned.split():
        if len(w) >= 4 and w not in _CORE_VOCAB:
            match = difflib.get_close_matches(w, _CORE_VOCAB, n=1, cutoff=0.8)
            out.append(match[0] if match else w)
        else:
            out.append(w)
    return " ".join(out)


def classify(message: str) -> tuple[str, float]:
    """Kembalikan (intent, confidence). Di bawah ambang -> 'lainnya'."""
    norm = _normalize_typos(message)
    words = set(tokenize(norm))
    if words & _PROMO_KEYWORDS:
        return "promo", 0.99
    if _is_recommendation(norm):
        return "rekomendasi", 0.99
    if words & _MENU_KEYWORDS:
        return "tanya_produk", 0.99
    conf = _MODEL.confidence(norm)
    best = max(conf, key=conf.get)
    if conf[best] < _THRESHOLD:
        return "lainnya", round(1.0 - float(conf[best]), 3)
    return best, round(float(conf[best]), 3)


def _match_context(message: str, context: ChatContext) -> list[str]:
    """Cari menu yang relevan dengan kata kunci pesan (deterministik)."""
    norm = _normalize_typos(message)
    words = {w for w in tokenize(norm) if len(w) > 2 and w not in _STOPWORDS and " " not in w}
    if not words:
        return []
    hits: list[str] = []
    for m in context.menus:
        name = str(m.get("name", ""))
        tags = " ".join(str(t) for t in m.get("tags", []))
        hay_tokens = set(re.sub(r"[^a-z0-9 ]", " ", f"{name} {tags}".lower()).split())
        if words & hay_tokens:
            hits.append(f"menu: {name}")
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
    if intent == "rekomendasi":
        return _recommendation_reply(message, context)
    if intent == "promo":
        if context.promos:
            norm_q = _normalize_typos(message)
            q_words = {
                w for w in tokenize(norm_q)
                if len(w) > 2 and w not in _STOPWORDS and w not in _PROMO_KEYWORDS and " " not in w
            }
            matched = [
                p for p in context.promos
                if q_words and any(
                    w in f"{p.get('title', p.get('name', ''))} {p.get('description', '')} {p.get('tag', '')}".lower()
                    for w in q_words
                )
            ]
            chosen = (matched or context.promos)[:5]
            lines = []
            for idx, p in enumerate(chosen, 1):
                title = str(p.get("title", p.get("name", ""))).strip()
                desc = str(p.get("description", "")).strip().rstrip(".")
                lines.append(f"{idx}. {title}" + (f" — {desc}." if desc else "."))
            if matched:
                intro = "Promo yang paling sesuai dengan pertanyaanmu di Ilmora Cafe:"
            elif any(k in norm_q for k in ("lain", "lainnya", "tambahan")):
                intro = f"Saat ini hanya ada {len(chosen)} promo aktif berikut di Ilmora Cafe:"
            else:
                intro = "Promo yang sedang berlaku di Ilmora Cafe:"
            return (
                intro + "\n" + "\n".join(lines)
                + "\nTunjukkan QR Member-mu di kasir untuk menggunakannya.",
                [f"promo: {str(p.get('title', p.get('name', '')))}" for p in chosen],
            )
        return (
            "Saat ini belum ada promo aktif di Ilmora Cafe, Kak. "
            "Poin member tetap terkumpul dari setiap transaksi dan bisa "
            "ditukar voucher hadiah.",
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
        compact_menus = [
            f"{m.get('name')} ({m.get('category')}, Rp{int(float(m.get('price') or 0)):,})"
            for m in (context.menus or [])[:20]
        ]
        compact_promos = [
            f"{p.get('title', p.get('name', ''))}: {p.get('description', '')}"
            for p in (context.promos or [])[:10]
        ]
        prompt = (
            "Kamu asisten Ilmora Cafe. Jawab pertanyaan pelanggan secara spesifik "
            "sesuai pertanyaannya, HANYA berdasarkan data berikut, dalam Bahasa Indonesia "
            "yang ramah dan ringkas. Jangan mengarang menu/promo di luar data.\n\n"
            f"Pertanyaan: {message}\n"
            f"Menu: {compact_menus}\n"
            f"Promo: {compact_promos}"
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
