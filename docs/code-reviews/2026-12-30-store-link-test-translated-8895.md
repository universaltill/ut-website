# The Store link test accepts a translated text (ut-docs#8895)

**Shipped:** `tests/download-msstore.spec.js` expected the English link text in
every language "until Weblate delivers a translation". Arabic has one now, so
the test blocked the language update (ut-website#139). It now expects the text
in that language's file, and English where there is none. The English wording
"United Kingdom only" has its own test.

**Review:** self-review; a test-only change with no effect on the site. Seen
failing in CI run 52755436440 with the Arabic text.

**Checked:** green with today's texts and with the new Arabic ones; the whole
Playwright suite with the new Arabic texts: 1,371 passed, 3 skipped.

**Pre-flight:** walked; no user-facing text, no secret.

**Verdict:** merge.
