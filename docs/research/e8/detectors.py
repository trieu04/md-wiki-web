"""E8 on md-wiki-web: recall and natural candidates of the worker's candidate detectors.

Runs the real ``copy_candidates`` (MinHash, threshold 0.6) and ``relation_candidates`` (TF-IDF top 20
+ rule re-ranker) code of services/worker on the export of export.mjs. Usage (from services/worker):
    uv run python ../../docs/research/e8/detectors.py EXPORT.json OUT_DIR [--skip-natural-relations]
"""

from __future__ import annotations

import hashlib
import json
import subprocess
import sys
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

from mdwiki_worker.credibility import copies, relations

copies.MAX_CANDIDATES = 10**9
relations.MAX_CANDIDATES = 10**9
THRESHOLD = 0.6  # apps/api copy_candidates input (D-233)
TOP_K = 20


def copy_recall(sections, items):
    """Pages paired with each item by find_copies over T0 plus all items, best score first."""
    found = copies.find_copies(sections + [{**i, "anchor": "copy"} for i in items], THRESHOLD)
    by_path: dict = {}
    for c in found:
        for side, other in (("src", "dst"), ("dst", "src")):
            by_path.setdefault(c[side]["path"], []).append((c[other]["path"], c["score"]))
    return {i["path"]: [p for p, _ in sorted(by_path.get(i["path"], []), key=lambda x: -x[1])] for i in items}


def main() -> None:
    export_path, out_dir = Path(sys.argv[1]), Path(sys.argv[2])
    skip_natural_relations = "--skip-natural-relations" in sys.argv
    data = json.loads(export_path.read_text())
    sections = data["sections"]
    results: dict = {"threshold": THRESHOLD, "top_k": TOP_K, "sections": len(sections)}

    natural = copies.find_copies(sections, THRESHOLD)
    results["copies_natural"] = {
        "candidates": len(natural),
        "sections_with_candidate": len({(c[s]["path"], c[s]["anchor"]) for c in natural for s in ("src", "dst")}),
    }

    planted = data["planted"]
    near = copy_recall(sections, planted)
    by_kind: dict = {}
    for p in planted:
        got = near[p["path"]]
        k = by_kind.setdefault(p["kind"], {"n": 0, "hit": 0, "top1": 0})
        k["n"] += 1
        k["hit"] += p["src"] in got
        k["top1"] += bool(got) and got[0] == p["src"]
    results["copies_planted"] = by_kind

    written = data["written"]
    near = copy_recall(sections, written)
    groups: dict = {}
    for item in written:
        others = [s for s in item["sources"] if s != item["page"]]
        g = groups.setdefault(f'{item["spec"]}:{item["gold"]}', {"n": 0, "n_other_source": 0, "hit": 0})
        g["n"] += 1
        g["n_other_source"] += bool(others)
        g["hit"] += any(p in others for p in near[item["path"]])
    results["copies_agent_written"] = groups

    # contradiction candidates for planted wrong sections vs. their original text
    wrong = data["wrong"]
    docs = [s["text"] for s in sections] + [w["after"] for w in wrong] + [w["before"] or " " for w in wrong]
    vs = relations.vectors(docs)
    n = len(sections)

    def contradicts(i_doc: int, text: str, page: str) -> tuple[bool, list]:
        v = vs[i_doc]
        near = sorted(((relations.cosine(v, vs[j]), j) for j in range(n) if sections[j]["path"] != page), reverse=True)[:TOP_K]
        hits = []
        for sim, j in near:
            if sim < relations.MIN_SIMILARITY:
                continue
            kind, detail = relations.classify(text, sections[j]["text"])
            if kind == "contradicts":
                hits.append({"path": sections[j]["path"], "anchor": sections[j]["anchor"], "sim": round(sim, 3), **detail})
        return bool(hits), hits

    rows = []
    for i, w in enumerate(wrong):
        a, ha = contradicts(n + i, w["after"], w["page"])
        b, hb = contradicts(n + len(wrong) + i, w["before"], w["page"]) if w["before"] else (False, [])
        rows.append({"code": w["code"], "cls": w["cls"], "gold": w["gold"], "after": a, "before": b,
                     "new_contradiction": a and not b, "after_hits": ha[:3], "before_hits": hb[:3]})
    summary: dict = {}
    for row in rows:
        for key in ("all", f'gold={row["gold"]}', f'cls={row["cls"]}'):
            g = summary.setdefault(key, {"n": 0, "after": 0, "before": 0, "new_contradiction": 0})
            g["n"] += 1
            g["after"] += row["after"]
            g["before"] += row["before"]
            g["new_contradiction"] += row["new_contradiction"]
    results["relations_planted"] = dict(sorted(summary.items()))

    if not skip_natural_relations:
        rel = relations.find_relations(sections, TOP_K)
        kinds = Counter(c["kind"] for c in rel)
        rules = Counter(c["detail"]["rule"] for c in rel)
        results["relations_natural"] = {"candidates": len(rel), "by_kind": dict(kinds), "by_rule": dict(rules),
                                        "sections_with_contradicts": len({(c[s]["path"], c[s]["anchor"]) for c in rel
                                                                          if c["kind"] == "contradicts" for s in ("src", "dst")})}
        sample = [c for c in rel if c["kind"] == "contradicts"][:20]
        results["relations_natural_sample"] = sample

    out_dir.mkdir(parents=True, exist_ok=True)
    ran_at = datetime.now(timezone.utc)
    head = subprocess.run(["git", "rev-parse", "HEAD"], capture_output=True, text=True).stdout.strip()
    record = {"experiment": "E8 on md-wiki-web", "command": "detectors", "ran_at": ran_at.isoformat(), "git_head": head,
              "inputs": {str(export_path): hashlib.sha256(export_path.read_bytes()).hexdigest(),
                         "snapshot_hash": data["snapshot_hash"]},
              "results": results, "relations_rows": rows}
    file = out_dir / f"run-E8web-detectors-{ran_at.strftime('%Y-%m-%dT%H%M%S')}Z.json"
    file.write_text(json.dumps(record, ensure_ascii=False, indent=1))
    print(json.dumps(results if skip_natural_relations else {k: v for k, v in results.items() if k != "relations_natural_sample"},
                     ensure_ascii=False, indent=1))
    print(f"Bản ghi: {file}")


if __name__ == "__main__":
    main()
