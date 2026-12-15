# -*- coding: utf-8 -*-
"""Rekomendasi menu — content-based filtering + fallback populer.

Diadaptasi dari prototipe lokal Minggu 1 (recommender_prototype.py) ke
bentuk kontrak tim: data masuk lewat badan request (menu_catalog dan
transaction_history), bukan file CSV. Perhitungan numerik memakai
scikit-learn (cosine_similarity), sesuai playbook tim.

Cara kerja:
- Setiap menu = vektor atas tag-nya; tag kategori dibobot 2x tag lain
  (mis. penyajian). Evaluasi leave-last-order-out pada data DS branch
  `data` (42 pelanggan): kategori saja hit@5 42,9%, kategori+penyajian
  bobot sama 35,7%, bobot kategori 2x 40,5% — bobot 2x dipilih sebagai
  kompromi akurasi vs alasan rekomendasi yang bisa dijelaskan.
- Profil member = jumlah vektor menu yang pernah dibeli (dibobot qty).
- Skor = cosine similarity profil vs tiap menu yang BELUM pernah dibeli.
- Member baru / tanpa riwayat yang dikenali -> fallback menu populer
  (diurutkan dari `popularity` resmi best seller pada katalog; bila
  popularitas tidak diisi, dari frekuensi di transaction_history,
  lalu urutan katalog).
- Alasan rekomendasi = tag yang sama antara profil dan menu.
"""

from collections import Counter

import numpy as np
from sklearn.metrics.pairwise import cosine_similarity

from app.schemas.recommendations import (
    MenuItem,
    RecommendationsData,
    RecommendedItem,
    TransactionItem,
)


CATEGORY_WEIGHT = 2.0


def _vectors(menu_catalog: list[MenuItem]):
    tags = sorted({t for m in menu_catalog for t in m.tags})
    vec = {
        m.menu_id: [
            (CATEGORY_WEIGHT if t == m.category else 1.0) if t in set(m.tags) else 0.0
            for t in tags
        ]
        for m in menu_catalog
    }
    names = {m.menu_id: m.name for m in menu_catalog}
    tag_sets = {m.menu_id: set(m.tags) for m in menu_catalog}
    return tags, vec, names, tag_sets


def recommend(
    member_id: str,
    transaction_history: list[TransactionItem],
    menu_catalog: list[MenuItem],
    top_n: int = 5,
) -> RecommendationsData:
    if not menu_catalog:
        return RecommendationsData(strategy="popular_fallback", items=[])

    tags, vec, names, tag_sets = _vectors(menu_catalog)

    bought: Counter = Counter()
    for r in transaction_history:
        if r.menu_id in vec:
            bought[r.menu_id] += r.qty

    if not bought:
        # Member baru / riwayat tidak dikenali: fallback populer.
        # Urutan utama: popularity resmi (best seller) dari katalog.
        # Cadangan bila popularity kosong: frekuensi riwayat, lalu katalog.
        history_count = Counter(
            r.menu_id for r in transaction_history if r.menu_id in vec
        )
        ordered = [
            m.menu_id
            for m in sorted(
                menu_catalog,
                key=lambda m: (-m.popularity, -history_count.get(m.menu_id, 0)),
            )
        ]
        items = [
            RecommendedItem(
                menu_id=mid,
                name=names.get(mid, ""),
                score=None,
                reason="fallback: menu populer (member baru / tanpa riwayat)",
            )
            for mid in ordered[:top_n]
        ]
        return RecommendationsData(strategy="popular_fallback", items=items)

    profile = [0] * len(tags)
    for mid, qty in bought.items():
        for i, v in enumerate(vec[mid]):
            profile[i] += v * qty
    profile_arr = np.array([profile], dtype=float)
    profile_tags = {t for t, p in zip(tags, profile) if p}

    scored: list[RecommendedItem] = []
    for m in menu_catalog:
        if m.menu_id in bought:
            continue
        vec_arr = np.array([vec[m.menu_id]], dtype=float)
        if np.linalg.norm(profile_arr) == 0 or np.linalg.norm(vec_arr) == 0:
            score = 0.0
        else:
            score = float(cosine_similarity(profile_arr, vec_arr)[0][0])
        shared = sorted(profile_tags & tag_sets[m.menu_id])
        scored.append(
            RecommendedItem(
                menu_id=m.menu_id,
                name=m.name,
                score=round(score, 3),
                reason=("tag sama: " + ", ".join(shared)) if shared else "-",
            )
        )
    popularity = {m.menu_id: m.popularity for m in menu_catalog}
    scored.sort(
        key=lambda r: (-(r.score or 0.0), -popularity.get(r.menu_id, 0.0), r.menu_id)
    )
    return RecommendationsData(strategy="content_based", items=scored[:top_n])
