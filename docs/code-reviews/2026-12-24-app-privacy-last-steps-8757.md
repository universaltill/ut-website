# Review record: the app privacy notice names the last steps in a problem report (ut-docs#8757)

App privacy notice, section 3, version 1.5. One sentence now says that a problem report also carries the last steps taken on the till, unless the sender unticks them. Tills have sent them since v0.39.0, so this corrects a gap in the notice; nothing new is sent.

- **Wording:** part of the text the owner approved personally on 2026-12-24 (ut-website#134 at 45f10532). The owner ordered this sentence to be published now, on the same day. It is not a Fable or a lawyer's approval. The parts about a support partner stay in #134 and are not published here.
- **Checked against the till:** the report form has the box "Attach recent steps on this till", ticked at the start (`ir-include-activity`, universal-till main).
- **Tests:** the page test failed first on "Version 1.5"; then all 40 legal page tests passed.
- **Follow-up:** #134 changes the same sentence, so it needs a merge from main before it is published.
