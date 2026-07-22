"""
Translation provider package.

Each translation engine must implement the common
TranslationProvider contract defined in providers.base.
"""

from providers.base import TranslationProvider

__all__ = [
    "TranslationProvider",
]