---
trigger: always_on
---
Style Lock v1.0 is frozen (STYLE_BIBLE.md, style-v1.json); change look values only with my OK.
Save tokens: read only needed files, small diffs, no whole-file rewrites, no full test/screenshot reruns unless a metric fails, max 1 fix iteration, reports <= 15 lines, English.
Performance budgets live in docs/PERF.md and must always hold.
Git: after each finished step: git add -A && git commit -m "<type>: <msg>" && git push.
After each phase: git tag phase-<n> && git push --tags. Never commit /reference, *.mp4, node_modules, dist, secrets. If auth is asked, stop and tell me.
