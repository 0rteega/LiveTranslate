# Transcript reading toolbar

Branch: `feature/transcript-reading-toolbar`

The listener's `/join/[id]` view now displays original speech in bold and the
selected translation beneath it. The reading toolbar controls display only;
translation delivery and audio playback continue when translations are hidden.
Messages with no original text retain their available text so they never become
empty. Source-language listeners see one copy of each passage.

## Manual testing before merging

1. Start a session from the operator console with a source language and a
   different listener language. Join its listener link and select that language.
2. Speak several passages. Confirm original text appears above its translation.
3. Open the reading toolbar using the menu beside **Transcript**. Confirm two
   buttons appear on the right and reserve space rather than cover the text.
4. Toggle the speech-bubble button. Confirm only translations disappear, original
   text remains, and audio continues. New passages should follow this preference.
   Toggle again to restore translations.
5. Press the text-size button three times. Confirm default → large → extra large
   → default, both languages resize, and long text wraps inside its card.
6. Close the toolbar. Confirm the transcript regains the available width and both
   reading preferences remain applied. Reopen to confirm their current state.
7. Reload and rejoin. Confirm translation visibility and text size are restored.
   The toolbar itself starts closed.
8. Test at a narrow mobile width (320px) and desktop width, including long words
   and multiline passages. Confirm no horizontal page scrolling or overlapping
   controls at any text size.
9. With enough passages to scroll, read an older passage and change each control.
   Confirm that passage stays in view as its text reflows. Do this between
   incoming messages; the existing arrival behavior still scrolls to new text.
10. Use Tab, Enter/Space, and Escape. Confirm visible focus, accessible button
    names, and Escape closes the toolbar and returns focus to its toggle.
11. Join as a listener in the source language. Confirm each passage appears once.
12. In a browser that blocks storage, confirm the controls still work; persistence
    is optional when browser storage is unavailable.

Preferences use the browser-local key `livetranslate:transcript-reading` and are
shared across listener sessions in that browser. No transcript text is stored.
