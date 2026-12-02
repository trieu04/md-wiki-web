# Demo data (local dev)

`seed.mjs` builds a small wiki with a review history that looks real. Everything goes through the real API, with no database writes.

- **People:** owner *Ha Le* plus 12 fictional people in 3 teams: reviewers Linh Nguyen, Marco Rossi and Aisha Khan (page authors of `microscopy/`, `stains/` and `analysis/` through `wiki-meta/owners.md`), 6 contributors and 3 readers. All of them share one password, stored in the `--accounts` file (mode 600).
- **Pages (22):** 18 are approved by the reviewer agent (*Reviewed by Agent*), 3 are escalated by the agent and approved by their page author (*Confirmed by 1 person*), and 2 are *Initial* (`microscopy/instruments/stereo-microscope`, `lab-notes/image-observations`). Most of the content comes from English Wikipedia (CC BY-SA, see `about/attribution.md`).
- **Evidence:** confirm ballots and source checks (DAPI *Confirmed by 3*, Hoechst, Cell painting, Basics and others) and one owner confirmation.
- **Under re-check (4 sections):** one rejected by readers (Trichrome › Procedure), one confirmed report (Rhodamine B › Safety), one retracted source (Time-lapse › Applications; the retraction is marked as demo) and one discussion on hold (High-content screening › Software). There is also one open report (Molecular beacon).
- **Sources the agent does not trust:** the agent's source checks put 3 more sections *Under re-check* with *not_supported* (Fourier ptychography › Advantages, Negative stain › Transmission electron microscopy, Colocalization › History, which a person had confirmed). Two sections stay *Reviewed by Agent* with the note "source not checkable" (*unverifiable*: CellProfiler › History, Molecular beacon › Applications). To add only this step to a wiki that is already seeded, run `node tools/demo/seed.mjs agent-checks --accounts …`.
- **Discussions:** 4 page topics, one of them resolved, plus the topics opened by the reports.
- **Contributions in flight:** an edit to a confirmed section, which the `checked_section` trigger refuses for the agent, so it is escalated to Marco; a fix to Trichrome, which the agent sends to a discussion; an edit that drops a citation and is sent back with a quality finding; a new page `stains/fluorescent/rhodamine`, escalated; an edit to Ultramicrotomy, published as version 2; and an unsubmitted draft by Minh. One agent approval is sampled for a spot check.

The worker has no model in local dev, so the script stands in for it. It posts the `quality_check` and `agent_review` results through the internal API (provider `demo-seed`, model `scripted`). The agent decides through the public API with a temporary `review` token, which is revoked at the end. After seeding, the agent is therefore unavailable and new contributions go to people.

## Rebuild from scratch

```sh
make backup                                   # keep the current state
# stop `make dev`; create an empty database and point .env at it and at a new, empty WIKI_ROOT
node tools/demo/seed.mjs prepare --root ~/md-wiki-data/wiki-demo
# start the API only (no worker), e.g. pnpm --filter @md-wiki/api dev with .env loaded
node tools/demo/seed.mjs seed --accounts ~/md-wiki-data/demo-accounts.json
# stop the API, then `make dev`
```

`seed` must run while the worker is stopped. Otherwise the worker picks up the jobs first and fails them, because it has no model.
