import re


FILLER_WORDS = [
    "uh",
    "um",
    "umm",
    "uhm",
    "erm",
    "ah",
    "eh",
    "éh",
    "hmm",
]


def clean_transcript(text: str) -> str:
    """
    Removes common filler words and extra whitespace while
    preserving the meaning of the sentence.
    """

    if not text:
        return ""

    cleaned = text

    for filler in FILLER_WORDS:
        cleaned = re.sub(
            rf"\b{re.escape(filler)}\b",
            "",
            cleaned,
            flags=re.IGNORECASE,
        )

    cleaned = re.sub(r"\s+", " ", cleaned)

    return cleaned.strip()


def is_hallucination(text: str) -> bool:
    """
    Detects obvious hallucination loops where the same phrase
    is repeated many times.
    """

    if not text:
        return False

    words = text.split()

    if len(words) < 20:
        return False

    phrase = " ".join(words[:5])

    occurrences = text.count(phrase)

    return occurrences >= 4