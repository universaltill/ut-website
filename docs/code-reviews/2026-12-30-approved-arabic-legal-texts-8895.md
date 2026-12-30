# The approved Arabic legal texts are pinned in the tests (ut-docs#8895)

**Shipped:** two tests let a legal text be English only, until a person approves
a translation. The owner approved the Arabic on 2026-12-30.
`tests/home-copy.spec.js` now holds the five approved Arabic promises word for
word (fees, card payments, German pilot, VAT); any other translation of them
still fails. `tests/wizard-rules.spec.js` knows the Arabic for "excl. VAT".

**Finding (fixed):** the first Arabic wording said "without VAT", which can be
read as no VAT due. It says "not including VAT" now, and the test pins that.

**Review:** self-review; tests only, nothing on the site changes. The texts had
their own independent check: ut-docs
`legal-reviews/2026-12-30-arabic-website-legal-texts-8895.md`.

**Checked:** both files green (77) with today's texts and with the complete
Arabic; the rest of the Playwright suite with the complete Arabic: 1,368 passed,
these two failed before the change.

**Pre-flight:** walked; no secret, no user-facing text.

**Verdict:** merge.
