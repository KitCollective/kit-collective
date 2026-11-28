# 04 · CI refuses raw styling

Status: done
Blocked by: 01
write-scope: scripts/check-mobile-design-tokens.mjs, scripts/tests/**, scripts/mobile-style-baseline.json, docs/agents/error-ratcheting.md

## What to build
Extend the existing mobile token check so numeric style values and font families outside the theme modules fail. Files that have them today go into a baseline that may only shrink.

## Acceptance criteria
- [ ] A new numeric padding, margin, radius, font size, width, height or gap outside a theme module fails with file and line.
- [ ] A `fontFamily` outside a theme module fails.
- [ ] Today's offenders (about 28 files) are listed in the baseline and the check passes.
- [ ] Adding a file or a new offence to the baseline fails.
- [ ] Style recipes read only from the theme.
- [ ] The check has tests and still runs in CI.

## State 2026-11-28

Built and tested. The baseline holds 45 files and 144 values (the 28 first estimated did not count width, height or min and max). Zero is allowed. The base-branch comparison applies once the baseline file exists on the base branch; until then only the exact count is enforced.
