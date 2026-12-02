# Novalitera Journal

Place Markdown files in a locale directory such as `cs/`. Use the same filename
for translations of the same article. Use a lowercase, hyphenated ASCII slug.
A file begins with JSON front matter delimited by lines containing three hyphens.

Required properties are `title`, `summary`, `publishedOn` (ISO date), and
`status` (`draft` or `published`). Optional `books` lists catalog IDs for
related titles. A published entry appears in HTML, RSS, sitemap and the public
marketing feed. Drafts never appear in the generated site. Keep article text in
the Markdown body. Raw HTML is disabled. Article images must use paths relative
to the site's `assets/` directory, e.g. `assets/social.jpg`.

This repository is public. Keep unpublished manuscripts that need to remain
private outside the repository.
