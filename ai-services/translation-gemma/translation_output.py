"""Conservative removal of explicit translator preambles, never arbitrary prose."""
import re

# If the speaker discusses translation, a matching introduction may be genuine
# content. Prefer retaining a wrapper to deleting a legitimate spoken sentence.
_SOURCE_TRANSLATION = re.compile(
    r"\b(?:translation|tradução|traducao|traducción|traduccion|traduction|traduzione|übersetzung)\b",
    re.IGNORECASE,
)
_PREAMBLE = re.compile(
    r"\A\s*"
    r"(?:(?:ok(?:ay)?|sure|certainly|of course)[ \t]*[!.,:]?[ \t\r\n]+)?"
    r"(?:here(?:['’]s|[ \t]+is)[ \t]+(?:your|the)[ \t]+translation"
    r"(?:[ \t]+(?:in|into)[ \t]+[^\n\r:：.!?]{1,48})?"
    r"|(?:aqui[ \t]+est[áa]|segue)[ \t]+a[ \t]+tradu[çc][ãa]o)"
    r"[ \t]*(?:[:：][ \t\r\n]*|[.!]?[ \t]*\r?\n+)",
    re.IGNORECASE,
)
_TURN_END = re.compile(r"(?:\s*<end_of_turn>)+\s*\Z")


def clean_translation_output(output: str, source_text: str) -> str:
    """Remove trailing turn markers and conservative translator wrappers."""
    # Some processor versions decode the turn marker as literal text even
    # with skip_special_tokens=True. Strip it before the source-content guard.
    output = _TURN_END.sub('', output).strip()
    if _SOURCE_TRANSLATION.search(source_text):
        return output
    return _PREAMBLE.sub('', output, count=1).strip()
