"""Clustering de tópicos offline (TF-IDF + KMeans + silhouette) para CampAR."""

from __future__ import annotations

from typing import Any

import numpy as np
from sklearn.cluster import KMeans
from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS, TfidfVectorizer
from sklearn.metrics import silhouette_score

from terrascout_actor.my_actor.nlp_analysis import (
    MAX_AUTO_CLUSTERS,
    MIN_SENTENCE_TOKENS,
    SPANISH_STOP_WORDS,
    normalize,
    tokenize,
)


def topic_terms(centroid: Any, terms: Any, n: int) -> list[str]:
    """Términos de mayor peso del centroide sin redundancia unigrama/bigrama."""
    picked: list[str] = []
    for i in centroid.argsort()[::-1]:
        if centroid[i] <= 0 or len(picked) >= n:
            break
        term = terms[i]
        if any(term in p.split() or p in term.split() for p in picked):
            continue
        picked.append(term)
    return picked


def find_topics(
    sentences: list[str],
    top_n: int = 3,
    n_clusters: int = 0,
    n_terms: int = 5,
    n_examples: int = 3,
    stop_words: str | None = "spanish",
    extra_stop_words: list[str] | None = None,
    log: Any = None,
) -> dict[str, Any]:
    """Descubre tópicos latentes en oraciones usando TF-IDF + KMeans + silhouette_score."""
    docs = list(dict.fromkeys(s for s in sentences if len(tokenize(s)) >= MIN_SENTENCE_TOKENS))
    empty: dict[str, Any] = {"n_clusters": 0, "silhouette": None, "n_sentences": len(docs), "items": []}
    if len(docs) < 2:
        return empty

    extra_stops = extra_stop_words or []
    if stop_words == "spanish":
        stops = set(SPANISH_STOP_WORDS)
    elif stop_words == "english":
        stops = set(ENGLISH_STOP_WORDS)
    else:
        stops = set()
    stops |= {normalize(w) for w in extra_stops}

    vectorizer = TfidfVectorizer(
        preprocessor=normalize,
        tokenizer=lambda s: [t for t in tokenize(s) if t not in stops and len(t) > 1 and not t.isdigit()],
        token_pattern=None,
        lowercase=False,
        ngram_range=(1, 2),
        sublinear_tf=True,
        min_df=1,
    )
    try:
        X = vectorizer.fit_transform(docs)
    except ValueError:
        return empty
    terms = vectorizer.get_feature_names_out()

    def fit(k: int) -> tuple[Any, float | None]:
        km_model = KMeans(n_clusters=k, n_init=10, random_state=42).fit(X)
        sil_score = silhouette_score(X, km_model.labels_, metric="cosine") if 1 < k < len(docs) else None
        return km_model, sil_score

    max_k = len(docs) - 1
    if n_clusters <= 0:
        upper = min(MAX_AUTO_CLUSTERS, max_k, max(top_n, int(np.sqrt(len(docs)))))
        candidates = range(min(top_n, max_k), upper + 1)
        fits = [fit(k) for k in candidates if k >= 2]
        km, sil = max(fits, key=lambda f: f[1] if f[1] is not None else -1) if fits else fit(1)
    else:
        km, sil = fit(max(1, min(n_clusters, max_k)))

    k = km.n_clusters
    if log is not None:
        log.info(f"KMeans: {len(docs)} oraciones, {X.shape[1]} términos, k={k}, silhouette={sil}")

    sizes = np.bincount(km.labels_, minlength=k)
    distances = km.transform(X)

    items = []
    for c in np.argsort(-sizes)[:top_n]:
        members = np.where(km.labels_ == c)[0]
        closest = members[np.argsort(distances[members, c])][:n_examples]
        items.append({
            "size": int(sizes[c]),
            "share": round(float(sizes[c]) / len(docs), 3),
            "terms": topic_terms(km.cluster_centers_[c], terms, n_terms),
            "sentences": [docs[i] for i in closest],
        })
    items = [{"rank": rank, **item} for rank, item in enumerate(items, 1)]

    return {
        "n_clusters": int(k),
        "silhouette": round(float(sil), 3) if sil is not None else None,
        "n_sentences": len(docs),
        "items": items,
    }
