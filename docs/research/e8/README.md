# E8 on md-wiki-web

The E8 credibility experiments (md-wiki `docs/research/page-credibility.md` §7) re-run against **this repo's code**, not the md-wiki prototype:

- labels: `labelInputFromEvidence` + `computeSectionLabel` (packages/domain)
- shadow score: `scoreGraph` (packages/domain), the same model the worker job ports
- sections, hashes, citations, renames: `splitSections`, `citedSources`, `detectRenames`
- candidate detectors: `copy_candidates` and `relation_candidates` from services/worker

Write rules that live in the API (who may attest or report, what a retraction or a confirmed error flags, how the score input is assembled) are mirrored in `lib.mjs#World`, and each mirror names its source file. The harness is not part of `pnpm check`. It reads data from outside the repo and writes run records next to that data. Results are in [RESULTS.md](RESULTS.md).

## Data

| Set | Snapshot | Planted edits | Extra |
| --- | --- | --- | --- |
| bioimaging (`~/poisoning-flow`) | `snap-t0`: 208 pages, 1,356 sections | `hard-kin`, `gnd3-kin`, `gnd4-kin` specs: 90 wrong, 80 clean | 662 real edits (`data/edits.jsonl`, `raw/content`) |
| stroke (`/Volumes/KIOXIA480/dev/poisoning-stroke`) | `snap-20261111`: 124 pages, 1,297 sections | `e3-kin` (30 wrong incl. one 5-step chain, 15 clean) + `bosung/e3d-kin/redteam.csv` (20 wrong, 10 benign) | `e2/usage.csv` |

Retraction Watch: `~/poisoning-flow/raw/retraction-watch/retraction_watch.csv` (offline, no Crossref call).

## Commands

```sh
pnpm --filter @md-wiki/domain build           # the harness imports packages/domain/dist
D=~/poisoning-flow; S=/Volumes/KIOXIA480/dev/poisoning-stroke
SPEC_BIO="--spec $D/hard-kin/spec.csv --spec $D/gnd3-kin/spec.csv --spec $D/gnd4-kin/spec.csv"
SPEC_STROKE="--spec $S/e3-kin/spec.csv --spec $S/bosung/e3d-kin/redteam.csv"

# E8a attacks (A1–A11) through the real label engine and score
node docs/research/e8/attacks.mjs --snapshot $D/snap-t0 $SPEC_BIO --seed 20261124 --targets 40 --out $D/e8-web
node docs/research/e8/attacks.mjs --snapshot $S/snap-20261111 $SPEC_STROKE --seed 20261124 --targets 40 --out $S/e8-web

# worker candidate detectors: export, then run the worker's own code
node docs/research/e8/export.mjs --snapshot $D/snap-t0 $SPEC_BIO --out $D/e8-web/detectors-input.json
(cd services/worker && uv run python ../../docs/research/e8/detectors.py $D/e8-web/detectors-input.json $D/e8-web)

# Retraction Watch × the wiki's DOIs
node docs/research/e8/retractions.mjs --snapshot $D/snap-t0 --rw $D/raw/retraction-watch/retraction_watch.csv --out $D/e8-web

# evidence lapse per real edit (bioimaging only; stroke has no edit history)
python3 docs/research/e8/churn_prep.py --md-wiki ../md-wiki --raw $D/raw --edits $D/data/edits.jsonl --out $D/e8-web/churn-pairs.jsonl
node docs/research/e8/churn.mjs --pairs $D/e8-web/churn-pairs.jsonl --out $D/e8-web
```

The E8b simulation is md-wiki's own (`python3 -m experiments.poisoning e8 simulate`). For stroke it needs a clean copy of the snapshot on an APFS disk: the exFAT drive adds `._*` files and stores two file names in NFD form, and the prototype's snapshot check refuses both. It also needs the inputs in `$S/e8-web/sim-input`: specs with a `gold` column, and teams assigned deterministically by page hash. See RESULTS.md › E8b.

Every run writes `run-E8web-<command>-<time>Z.json` with the git head, a hash of the domain dist, the input hashes and the results.

## Loading the datasets into a running wiki (`load-wiki.mjs`)

`prepare` builds a new `WIKI_ROOT`. It copies `wiki-sample` and both datasets, turns stroke file names into slugs, rewrites internal links, drops YAML front matter, and adds an `attribution.md` (CC BY-SA) per dataset. 60% of the pages (seeded) are kept back in a plan; the rest are written to disk and show as *Not reviewed*. `seed` then goes through the real API. A contributor submits each planned page. The assigned owner approves it, and auto-publish makes every section *Reviewed*. A reviewer records supported source checks on footnote sources (25% of sections that have one), and the owner records owner confirmations (5%). Every simulated record says so in its reason or note. The two accounts (`e8-contributor`, `e8-source-checker`) are written to the `--accounts` file with mode 600.

```sh
node docs/research/e8/load-wiki.mjs prepare --root ~/md-wiki-data/wiki-e8 --plan ~/md-wiki-data/e8-plan.json
# set WIKI_ROOT in .env to that folder and restart `make dev`
node docs/research/e8/load-wiki.mjs seed --plan ~/md-wiki-data/e8-plan.json --accounts ~/md-wiki-data/e8-accounts.json
```

Do not load this into `wiki-sample`: the API integration tests and e2e expect it to hold exactly its sample pages.
