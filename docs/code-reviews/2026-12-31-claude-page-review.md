# Independent review of the Claude page (ut-docs#5318)

Checked against the code that is live today: address, client ID, tool list, limits, button names.

- Right: the connector address, the client ID with an empty secret, the report tools, 50 items, 3 waiting proposals, 1 hour, 7 days, 5 connections, 90 days.
- Corrected in en-gb, de-de and tr-tr:
  - the steps for confirming a proposal and for typing the code did not match my.;
  - it did not name the plan the connector needs (Shop or higher, as on the support page);
  - it called the connection "read-only" on shops without the cloud-managed catalogue; reports and till settings can be proposed there too;
  - an active connection is ended with **Disconnect**, not "Revoke";
  - a grammar slip in the German and in the Turkish disclaimer.
- `claude-page.spec.js` has a new test per language, red first. The claim, compliance, plan-name and mail guards pass.
- Open: a reader of German and of Turkish; the legal check of public texts.
