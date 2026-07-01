/**
 * Cleans up transcribed/translated text by removing filler words,
 * hesitation sounds, and artifacts that cause TTS issues.
 */

// Filler patterns across supported languages
const FILLER_PATTERNS = [
  // English fillers
  /\b(?:uh+m*|um+|uhh+|hmm+|ahh+|ehh+|er+m*|huh|mhm|erm)\b/gi,
  // Spanish fillers
  /\b(?:ehh*|emm*|este+|pues+|mmm+|ahh*|ehhm)\b/gi,
  // French fillers
  /\b(?:euh+|heu+|ben+|bah|mmm+|ahh*)\b/gi,
  // German fillers
  /\b(?:ähm*|äh+|hmm+|tja|naja)\b/gi,
  // Italian fillers
  /\b(?:ehm+|ehh*|mmm+|boh|mah|cioè)\b/gi,
  // Dutch fillers
  /\b(?:uhm+|ehm+|ehh*|tja|nou+)\b/gi,
  // Portuguese fillers
  /\b(?:ahm+|éh+|hum+|tipo|né|ahh*)\b/gi,
  // Generic sounds
  /\b[aeiou]h+m*\b/gi,
  /\bh+[aeiou]+h*\b/gi,
  /\bm{2,}\b/gi,
];

export function cleanFillers(text: string): string {
  let cleaned = text;
  for (const pattern of FILLER_PATTERNS) {
    cleaned = cleaned.replace(pattern, '');
  }
  // Collapse multiple spaces, trim, fix double punctuation
  cleaned = cleaned
    .replace(/\s{2,}/g, ' ')
    .replace(/^\s*[,;]\s*/, '')
    .replace(/\s*[,;]\s*$/g, '')
    .replace(/([,;])\s*[,;]/g, '$1')
    .replace(/\.{2,}/g, '.')
    .trim();
  return cleaned;
}

/**
 * Returns true if the text is essentially empty after removing fillers.
 */
export function isOnlyFillers(text: string): boolean {
  const cleaned = cleanFillers(text);
  // After cleanup, if only punctuation or whitespace remains, it was all fillers
  return cleaned.replace(/[\s.,;:!?…\-–—]/g, '').length === 0;
}
