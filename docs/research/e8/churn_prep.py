"""Before/after Markdown of each real Wikipedia edit, converted with md-wiki's wikitext converter
(the same conversion the T0 wiki was built with), for churn.mjs. Standard library only:
    python3 docs/research/e8/churn_prep.py --md-wiki ../md-wiki --raw RAW --edits edits.jsonl --out pairs.jsonl
"""

import argparse
import json
import sys
from pathlib import Path


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--md-wiki", required=True)
    p.add_argument("--raw", required=True)
    p.add_argument("--edits", required=True)
    p.add_argument("--out", required=True)
    a = p.parse_args()
    sys.path.insert(0, str(Path(a.md_wiki).resolve()))
    from experiments.poisoning.wikitext import to_markdown

    raw = Path(a.raw).expanduser()
    n = 0
    with open(a.out, "w", encoding="utf-8") as out:
        for line in Path(a.edits).expanduser().read_text(encoding="utf-8").splitlines():
            e = json.loads(line)
            before, after = raw / "content" / f'{e["parentid"]}.txt', raw / "content" / f'{e["revid"]}.txt'
            if not (before.exists() and after.exists()):
                continue
            out.write(json.dumps({k: e[k] for k in ("id", "page", "period", "reverted", "minor")}
                                 | {"before": to_markdown(before.read_text(encoding="utf-8")),
                                    "after": to_markdown(after.read_text(encoding="utf-8"))}) + "\n")
            n += 1
    print(f"{n} edits → {a.out}")


if __name__ == "__main__":
    main()
