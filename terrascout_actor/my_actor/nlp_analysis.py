"""Módulo de análisis NLP, similitud difusa y orquestación del pipeline CampAR.

Concentra toda la lógica de negocio separada de `main.py` (Regla R4):
- normalize(text)
- tokenize(text)
- split_sentences(content)
- SentenceIndex
- fuzzy_count(index, query, scorer_name, threshold)
- find_topics(sentences, top_n, n_clusters, n_terms, n_examples, stop_words, extra_stop_words)
- execute_terrascout_pipeline(actor_input, log, precomputed_topics)
"""

from __future__ import annotations

import difflib
import re
import unicodedata
from collections import Counter, defaultdict
from typing import Any

try:
    from rapidfuzz import fuzz, process
    HAS_RAPIDFUZZ = True
except ImportError:
    HAS_RAPIDFUZZ = False
    fuzz = None
    process = None


# ---------------------------------------------------------------- Constantes y Expresiones Regulares
DEFAULT_THRESHOLD = 85.0
SHORT_QUERY_LEN = 3
MIN_SENTENCE_TOKENS = 3
MAX_AUTO_CLUSTERS = 10
SENTENCE_SPLIT = re.compile(r"(?<=[.!?])\s+")
TOKEN_RE = re.compile(r"[^\W_]+(?:['’][^\W_]+)*")

SPANISH_STOP_WORDS = {
    "de", "la", "que", "el", "en", "y", "a", "los", "del", "se", "las", "por", "un", "para",
    "con", "no", "una", "su", "al", "lo", "como", "mas", "pero", "sus", "le", "ya", "o",
    "este", "si", "porque", "esta", "entre", "cuando", "muy", "sin", "sobre", "tambien",
    "me", "hasta", "hay", "donde", "quien", "desde", "todo", "nos", "durante", "todos",
    "uno", "les", "ni", "contra", "otros", "ese", "eso", "ante", "ellos", "e", "esto",
    "mi", "antes", "algunos", "unos", "yo", "otro", "otras", "otra", "tanto", "esa",
    "estos", "mucho", "quienes", "nada", "muchos", "cual", "poco", "ella", "estar",
    "estas", "algunas", "algo", "nosotros", "mis", "tu", "te", "ti", "tus", "ellas",
    "nosotras", "vosotros", "vosotras", "os", "mio", "mia", "mios", "mias", "tuyo",
    "tuya", "tuyos", "tuyas", "suyo", "suya", "suyos", "suyas", "nuestro", "nuestra",
    "nuestros", "nuestras", "vuestro", "vuestra", "vuestros", "vuestras", "esos", "esas",
    "es", "son", "fue", "era", "ser", "tiene", "tienen", "buen", "bueno", "buena", "bien",
}

CALAMUCHITA_LOCALITIES = [
    "Santa Rosa de Calamuchita",
    "Villa General Belgrano",
    "La Cumbrecita",
    "Villa Rumipal",
    "Villa del Dique",
    "Embalse",
    "Los Reartes",
    "Villa Yacanto",
]

PUNILLA_LOCALITIES = [
    "Villa Carlos Paz",
    "Cosquín",
    "La Falda",
    "Villa Giardino",
    "La Cumbre",
    "Capilla del Monte",
    "Tanti",
    "Huerta Grande",
]

ALL_LOCALITIES = CALAMUCHITA_LOCALITIES + PUNILLA_LOCALITIES


# ---------------------------------------------------------------- Fallbacks para Similitud Difusa
def _fallback_ratio(s1: str, s2: str) -> float:
    return difflib.SequenceMatcher(None, s1, s2).ratio() * 100.0


def _fallback_partial_ratio(s1: str, s2: str) -> float:
    if len(s1) > len(s2):
        s1, s2 = s2, s1
    if not s1:
        return 100.0 if not s2 else 0.0
    n1 = len(s1)
    best = 0.0
    for i in range(len(s2) - n1 + 1):
        sub = s2[i:i + n1]
        r = difflib.SequenceMatcher(None, s1, sub).ratio() * 100.0
        if r > best:
            best = r
    return best


def _fallback_token_sort_ratio(s1: str, s2: str) -> float:
    t1 = " ".join(sorted(s1.split()))
    t2 = " ".join(sorted(s2.split()))
    return _fallback_ratio(t1, t2)


def _fallback_token_set_ratio(s1: str, s2: str) -> float:
    t1 = " ".join(sorted(set(s1.split())))
    t2 = " ".join(sorted(set(s2.split())))
    return _fallback_ratio(t1, t2)


def _fallback_wratio(s1: str, s2: str) -> float:
    r = _fallback_ratio(s1, s2)
    pr = _fallback_partial_ratio(s1, s2)
    ts = _fallback_token_sort_ratio(s1, s2)
    return max(r, pr * 0.9, ts * 0.95)


FALLBACK_SCORERS = {
    "ratio": _fallback_ratio,
    "partial_ratio": _fallback_partial_ratio,
    "token_sort_ratio": _fallback_token_sort_ratio,
    "token_set_ratio": _fallback_token_set_ratio,
    "WRatio": _fallback_wratio,
}

if HAS_RAPIDFUZZ:
    SCORERS = {
        "ratio": fuzz.ratio,
        "partial_ratio": fuzz.partial_ratio,
        "token_sort_ratio": fuzz.token_sort_ratio,
        "token_set_ratio": fuzz.token_set_ratio,
        "WRatio": fuzz.WRatio,
    }
else:
    SCORERS = FALLBACK_SCORERS


# ---------------------------------------------------------------- Normalización y Tokenización
def normalize(text: str) -> str:
    """Minúsculas y sin acentos: 'Ingeniería' -> 'ingenieria'."""
    if not text:
        return ""
    norm = unicodedata.normalize("NFKD", str(text).lower())
    return "".join(c for c in norm if not unicodedata.combining(c))


def tokenize(text: str) -> list[str]:
    """Extrae tokens normalizados."""
    if not text:
        return []
    return [normalize(t) for t in TOKEN_RE.findall(str(text))]


def _split_line_sentences(line: str) -> list[str]:
    """Divide una línea de texto en oraciones no vacías."""
    return [s.strip() for s in SENTENCE_SPLIT.split(line) if s.strip()]


def _split_single_text(text: str) -> list[str]:
    """Limpia HTML y extrae oraciones de un único texto."""
    clean_text = re.sub(r"<[^>]+>", " ", str(text))
    sentences: list[str] = []
    for line in clean_text.splitlines():
        sentences.extend(_split_line_sentences(line))
    return sentences


def split_sentences(content: dict[str, str] | list[str]) -> list[str]:
    """Divide oraciones respetando signos de puntuación (. ! ?) y limpiando tags HTML."""
    sentences: list[str] = []
    if isinstance(content, dict):
        texts = content.values()
    elif isinstance(content, list):
        texts = content
    else:
        texts = [content]

    for text in texts:
        if text:
            sentences.extend(_split_single_text(text))
    return sentences


# ---------------------------------------------------------------- Índice de N-Gramas
def _append_sentence_ngrams(
    index: dict[str, list[int]],
    toks: list[str],
    sent_idx: int,
    n: int,
) -> None:
    """Agrega los n-gramas de una oración al índice."""
    for j in range(len(toks) - n + 1):
        index[" ".join(toks[j:j + n])].append(sent_idx)


class SentenceIndex:
    """Índice de n-gramas -> oraciones donde aparecen."""

    def __init__(self, content: dict[str, str] | list[str]) -> None:
        self.sentences = split_sentences(content)
        self._tokens = [tokenize(s) for s in self.sentences]
        self._ngrams: dict[int, dict[str, list[int]]] = {}

    def ngrams(self, n: int) -> dict[str, list[int]]:
        """Construye y cachea el diccionario de n-gramas de longitud `n`."""
        if n not in self._ngrams:
            index: dict[str, list[int]] = defaultdict(list)
            for i, toks in enumerate(self._tokens):
                _append_sentence_ngrams(index, toks, i, n)
            self._ngrams[n] = dict(index)
        return self._ngrams[n]


# ---------------------------------------------------------------- Contador Difuso
def fuzzy_count(
    index: SentenceIndex,
    query: str,
    scorer_name: str = "ratio",
    threshold: float = DEFAULT_THRESHOLD,
) -> dict[str, Any]:
    """Busca menciones exactas o difusas de una query en el corpus indexado."""
    empty: dict[str, Any] = {"count": 0, "sentences": [], "variants": {}}
    q_tokens = tokenize(query)
    if not q_tokens:
        return empty

    q = " ".join(q_tokens)
    if len(q) <= SHORT_QUERY_LEN:
        scorer_name, threshold = "ratio", 100.0

    vocab = index.ngrams(len(q_tokens))
    if not vocab:
        return empty

    if len(q) > SHORT_QUERY_LEN:
        min_cand_len = max(4, int(len(q) * 0.55))
        choices = [c for c in vocab if len(c) >= min_cand_len]
    else:
        choices = list(vocab)

    if not choices:
        return empty

    if HAS_RAPIDFUZZ:
        scorer = SCORERS.get(scorer_name, fuzz.ratio)
        matches = process.extract(q, choices, scorer=scorer, score_cutoff=threshold, limit=None)
    else:
        scorer_func = FALLBACK_SCORERS.get(scorer_name, _fallback_ratio)
        matches = []
        for choice in choices:
            score = scorer_func(q, choice)
            if score >= threshold:
                matches.append((choice, score, None))

    count = 0
    hit_ids: set[int] = set()
    variants: dict[str, dict[str, Any]] = {}
    for form, score, _ in sorted(matches, key=lambda m: (-m[1], m[0])):
        occurrences = vocab[form]
        count += len(occurrences)
        hit_ids.update(occurrences)
        variants[form] = {"count": len(occurrences), "score": round(float(score), 1)}

    return {
        "count": count,
        "sentences": [index.sentences[i] for i in sorted(hit_ids)],
        "variants": variants,
    }


# ---------------------------------------------------------------- Resumen Determinístico de Tópicos (Sin Entrenamiento)
def _count_sentence_tokens(sent: str, stops: set[str], counts: Counter[str]) -> None:
    """Acumula frecuencias de tokens informativos de una oración."""
    for tok in tokenize(sent):
        if tok not in stops and len(tok) > 1 and not tok.isdigit():
            counts[tok] += 1


def _build_topic_item(
    rank: int,
    terms: list[str],
    docs: list[str],
    n_examples: int,
) -> dict[str, Any]:
    """Arma un ítem de tópico usando coincidencia determinística de términos."""
    term_set = set(terms)
    matched = [doc for doc in docs if term_set.intersection(tokenize(doc))]
    return {
        "rank": rank,
        "size": len(matched),
        "share": round(len(matched) / max(len(docs), 1), 3),
        "terms": terms,
        "sentences": matched[:n_examples],
    }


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
    """Resume tópicos frecuentes sin entrenamiento ni dependencias de clustering."""
    docs = list(dict.fromkeys(s for s in sentences if len(tokenize(s)) >= MIN_SENTENCE_TOKENS))
    empty: dict[str, Any] = {"n_clusters": 0, "silhouette": None, "n_sentences": len(docs), "items": []}
    if len(docs) < 2:
        return empty

    stops = set(SPANISH_STOP_WORDS) if stop_words == "spanish" else set()
    stops |= {normalize(w) for w in (extra_stop_words or [])}

    counts: Counter[str] = Counter()
    for doc in docs:
        _count_sentence_tokens(doc, stops, counts)

    if not counts:
        return empty

    target_k = max(1, min(n_clusters if n_clusters > 0 else top_n, MAX_AUTO_CLUSTERS))
    ranked_terms = [term for term, _ in counts.most_common(target_k * max(1, n_terms))]
    items: list[dict[str, Any]] = []
    for idx in range(min(top_n, target_k)):
        chunk = ranked_terms[idx * n_terms:(idx + 1) * n_terms]
        if chunk:
            items.append(_build_topic_item(len(items) + 1, chunk, docs, n_examples))

    if log is not None:
        log.info(f"Tópicos por frecuencia: {len(docs)} oraciones, {len(items)} grupos.")

    return {
        "n_clusters": len(items),
        "silhouette": None,
        "n_sentences": len(docs),
        "items": items,
    }


def _score_single_listing(
    item: dict[str, Any],
    text: str,
    words: list[str],
    scorer_name: str,
    threshold: float,
) -> dict[str, Any]:
    """Calcula el conteo difuso de servicios para una publicación."""
    item_index = SentenceIndex([text])
    detected_services: list[str] = []
    for word in words:
        res = fuzzy_count(item_index, word, scorer_name=scorer_name, threshold=threshold)
        if res["count"] > 0:
            detected_services.append(word)

    enhanced_item = dict(item)
    enhanced_item["score_servicios"] = len(detected_services)
    enhanced_item["servicios_detectados"] = detected_services
    return enhanced_item


def score_listings_infrastructure(
    ml_listings: list[dict[str, Any]],
    words: list[str],
    scorer_name: str,
    threshold: float,
) -> tuple[list[dict[str, Any]], list[str]]:
    """Enriquece publicaciones con conteo difuso de servicios e infraestructura."""
    listing_texts = [
        f"{item.get('titulo_publicacion', '')}. {item.get('localidad_raw', '')}."
        for item in ml_listings
    ]
    enhanced_listings: list[dict[str, Any]] = []
    for idx, item in enumerate(ml_listings):
        enhanced_listings.append(
            _score_single_listing(item, listing_texts[idx], words, scorer_name, threshold)
        )
    return enhanced_listings, listing_texts


def execute_terrascout_pipeline(
    actor_input: dict[str, Any],
    log: Any,
    precomputed_topics: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Ejecuta scoring difuso y resumen NLP exclusivamente sobre datos recibidos vía SDK."""
    ml_listings = list(actor_input.get("listings") or actor_input.get("records") or [])
    gmaps_reviews = list(actor_input.get("reviews") or [])

    words = actor_input.get("words") or ["agua", "luz", "escritura", "arboleda", "asfalto", "rio"]
    scorer_name = actor_input.get("scorer") or "ratio"
    threshold = float(actor_input.get("threshold", DEFAULT_THRESHOLD))
    top_topics = int(actor_input.get("top_topics", 3))
    n_clusters = int(actor_input.get("n_clusters", 0))
    n_terms = int(actor_input.get("n_terms", 5))
    n_examples = int(actor_input.get("n_examples", 3))
    stop_words = actor_input.get("stop_words", "spanish")
    extra_stop_words = actor_input.get("extra_stop_words") or [
        "camping", "lugar", "cordoba", "muy", "mas", "anos", "hace", "dia", "dias", "bueno", "buena", "bien"
    ]

    log.info(
        f"CampAR GeoRadar Actor (SDK puro): {len(ml_listings)} publicaciones, {len(gmaps_reviews)} reseñas."
    )

    enhanced_listings, listing_texts = score_listings_infrastructure(
        ml_listings=ml_listings,
        words=words,
        scorer_name=scorer_name,
        threshold=threshold,
    )

    topics_res: dict[str, Any] = dict(precomputed_topics) if isinstance(precomputed_topics, dict) else {}
    if not topics_res:
        review_sentences = [str(r["texto_reseña"]) for r in gmaps_reviews if r.get("texto_reseña")]
        sentences_for_topics = review_sentences if len(review_sentences) >= 2 else split_sentences(listing_texts)
        if len(sentences_for_topics) >= 2:
            topics_res = find_topics(
                sentences=sentences_for_topics,
                top_n=top_topics,
                n_clusters=n_clusters,
                n_terms=n_terms,
                n_examples=n_examples,
                stop_words=stop_words,
                extra_stop_words=extra_stop_words,
                log=log,
            )

    return {
        "enhanced_listings": enhanced_listings,
        "topics_res": topics_res,
        "total_listings": len(enhanced_listings),
    }
