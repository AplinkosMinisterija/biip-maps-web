These screenshots show synthetic public snow footprint survey fixtures, captured by
`scripts/hunting-browser/check.mjs` at 1440 × 900 and 390 × 844. They contain no live data.
See `scripts/hunting-browser/README.md` for the repeatable checks and fixture setup.

| View | Desktop | Phone |
| --- | --- | --- |
| Map | [1440-map.png](1440-map.png) | [390-map.png](390-map.png) |
| Table | [1440-table.png](1440-table.png) | [390-table.png](390-table.png) |
| Route card | [1440-card.png](1440-card.png) | [390-card.png](390-card.png) |

The route colour uses the newest matching survey's status. Survey table rows retain the
survey's full footprint total; KPI, species and municipality summaries use the selected
species when a species filter is applied. Counts include records without map geometry.
Municipality IDs remain filterable when the public name lookup is unavailable.

Validation used Node 20.20.2 and Yarn 1.22.22. Typecheck, the existing hunting/hub unit
self-checks, the additional public footprint assertions, changed-source lint and all five
browser scenarios passed. Full-repository lint also ran: it still reports the baseline's
8 errors and 57 warnings outside the changed source files, in the map download template,
fishing statistics event directive, generated boundary client comments and map utilities.
There was no checked-in Playwright suite before this change; the new harness covers
standalone, embedded and production-gated behaviour without contacting upstream systems.
