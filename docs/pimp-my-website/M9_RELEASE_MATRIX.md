# M9 — Release-candidate evidence and rollback

**State: NO-GO.** Work started 2026-12-23. Baseline source `ad8b030165a94295aacb726c77fd9f12f414d271`.
Observed production theme `170386751743` (MAIN). The owner authorized branch-only push and creation of an unpublished duplicate, not publication.
A Shopify duplication request named "MELATO Pimp My Website — M8 M9 Unpublished QA" returned
`newTheme: null`, no user errors; subsequent complete theme inventories did not contain it.
No candidate theme ID, exact preview, or backup content has been proven. Do not resubmit an
ambiguous mutation or use MAIN as a candidate. Reconcile duplicate existence in Shopify first.

## Independent evidence matrix

| Gate | Evidence | Status |
| --- | --- | --- |
| Original branch baseline | Clean clone at above SHA; 194 tests pass | Observed |
| M8 test suite | 200 tests pass, no failures/skips; includes Liquid fixture rendering in EN/FR/AR and actual assignment snapshot | Local pass |
| Bible and storefront integrity | Executable Bible check, actual workflow Python body and syntax checks | Local pass |
| Template/asset inventory | 56 recursive templates; zero unresolved local literal dependencies/assigned suffixes; 3 platform-section preview checks | Static pass; runtime open |
| Live/branch parity | 42 identical template/layout files; 5 template deltas plus settings_data mismatch | **Blocked** |
| App integration | 4 matching app embed types and enabled states; live FAQ shows Ask Melato and BubblaV widget | Settings/runtime review open |
| Browser baseline EN FAQ | Public page desktop; FAQ H1, functioning first accordion, skip link, footer/legal destination links; no form submission | Observed baseline only |
| Browser baseline FR FAQ | Public desktop page shows French shell but English FAQ content/announcement and wishlist accessible name/link pointing to unlocalized route; intro appears very low contrast in screenshot | Defect, not candidate evidence |
| Browser candidate | Exact unpublished theme with branch files, EN/FR/AR, keyboard, mobile, desktop | **Not run** |
| Commerce flow | Native product/variants → add → cart mutations → checkout handoff in isolated session; stop before any purchase or address/payment submission | **Not run** |
| Services/account | Native page content, test account, form invalid state, policies, FAQ disclosures, saved-state persistence | **Not run** |
| Search/editorial/404 | Predictive and native result pages, pagination, empty states, journal/list/detail, localized 404 recovery | **Not run** |
| Fragrance and all alternates | Real product category, availability, canonical contract; every active and retained alternate verified | **Not run** |
| Accessibility | Keyboard/Safari/VoiceOver, focus, contrast, 320px reflow, zoom, reduced motion, RTL | **Not run** (fixture semantics only) |
| Performance | Baseline vs candidate LCP/INP/CLS, budget comparison, long sessions, WebGL fallback and app isolation | **Not run** |
| SEO/analytics | Real canonical, hreflang, JSON-LD, consent/debug events/currency, no duplicate events | **Not run** |
| Owner visual signoff | Desktop/mobile screenshots of actual candidate | **Pending** |
| Backup and rollback | Verified current theme export, isolated restore rehearsal, previous theme identity at launch | **Not rehearsed** |
| Candidate freeze | CI green for exact SHA and matching unpublished Shopify theme ID/settings hash | **Not frozen** |
| Release approval | Explicit authorization for publish and monitored launch | **Not granted** |

## Defect register

- M8-01 (P1 pending validation): assigned page/article suffixes absent from both baseline Git and
  the live template inventory. Native aliases added; candidate runtime confirmation pending.
- M8-02 (P1): five live templates and settings differ from Git. Resolve every difference via
  normalized live export and review before staging. Keep all merchant app embeds and settings.
- M8-03 (P1): French FAQ renders English answers/headings; announcement and wishlist remain English;
  wishlist href loses locale. Confirm translation owner and localize without altering policy facts.
- M8-04 (P1 candidate check): FAQ intro appears light gray on white; measure computed contrast
  and correct at owning declaration, not with a global override.
- M8-05 (P1 verification): blog main list disabled by existing merchant setting; alternate
  preview added, no default setting changed. Decide activation after owner and candidate review.
- M9-01 (release blocker): historical QA theme is MAIN, duplicate outcome indeterminate.
  Never stage or publish against it.

## Candidate assembly and rollback drill

1. Verify exact live role and export theme source/settings privately. Compare complete inventory;
   record SHA-256, app embed states and assignment counts. Keep credentials/download URLs out of Git.
2. Verify newly duplicated theme ID and UNPUBLISHED role in Shopify. Keep the source live theme untouched.
3. Review live-vs-branch conflicts. Use existing `scripts/prepare-reconciled-theme.mjs` only
   according to its documented inputs; preserve live settings and app embeds. Stage reviewed
   source in the unpublished theme only. Verify every changed file/settings digest after upload.
4. Freeze candidate SHA and theme ID **after** all changes. Re-run CI and the full matrix
   on that exact pair. Record desktop/mobile evidence and checkout handoff (no purchase).
5. Rehearse restore of the verified backup in a separate unpublished context; compare checksum
   inventory and native shopper journeys. A unit test of candidate assembly is not a Shopify rollback.
6. Release remains owner-only: immediately before publication verify current MAIN ID, exact candidate,
   backup and rollback target, mandatory guard receipts, no P0/P1 defect, budget or approved exception,
   then obtain explicit authorization. No auto-publish, no automatic PR merge.
7. After authorized publication monitor route health, cart/checkout handoff, errors, consent and
   available funnel signals. Roll back to the verified previous theme for purchase blockers,
   blank/contrast regression, repeat freeze or material instability; do not revert inventory/orders
   or product data. Recheck storefront routes and record incident evidence.

## Next execution

Confirm the unpublished duplicate exists before any Shopify upload. Stage only reconciled candidate
files after approval; then execute the outstanding matrix with evidence and obtain manual signoff.
The previously recorded M7 preview screenshots are historical evidence, not this candidate's receipts.
