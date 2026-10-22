# Listener reading controls

Branch: `feature/transcript-reading-toolbar`

The listener's `/join/[id]` header has three buttons in order: **Audio**, **Text
size**, **Original text on/off**. All remain visible while scrolling. There is no
expandable toolbar or separate transcript header, and cards use the full reading
width. Translations always remain visible. Original speech appears above the
translation when enabled; turning it off leaves only the translation. Audio and
message delivery are unaffected.

## Manual testing before merging

1. Start a session with a source language and a different listener language.
   Join its listener link and select that language.
2. Speak several passages. Confirm muted originals appear above bold, bright
   translations. Translations should stay bold and bright with originals off.
3. Confirm header buttons appear in order: Audio, Text size, Original text.
   Scroll through a long transcript and confirm all three stay visible.
4. Toggle Original text off. Confirm only originals disappear, translations stay
   visible, and audio continues. New passages should follow this preference.
   Toggle again to restore originals.
5. Press Text size three times. Confirm default → large → extra large → default,
   both languages resize, and long text wraps inside its card.
6. Reload and rejoin. Confirm original visibility and text size are restored.
   A saved visibility preference from the previous translation-toggle design
   should not hide translations or change the default original visibility.
7. Test at 320px, 375px, and desktop widths, including long session/language names
   and multiline passages. Confirm no horizontal scrolling or overlapping controls.
8. Read an older passage and change each control. Confirm the passage stays in
   view as text reflows. Test between incoming messages; existing arrival behavior
   still scrolls to new text.
9. Use Tab and Enter/Space. Confirm visible focus, accessible button names,
   and toggle states that match original visibility and audio.
10. Join in the source language. Confirm each passage appears once and stays
    visible when originals are off. Messages without original text should also
    always display their available translation.
11. Block browser storage and confirm controls still work. Persistence is optional
    when browser storage is unavailable.

Preferences use the browser-local key `livetranslate:transcript-reading` and are
shared across listener sessions in that browser. No transcript text is stored.
