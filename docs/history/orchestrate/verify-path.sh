#!/usr/bin/env bash
# verify-path.sh <ID> -> path of the task's verify script; for merged tasks (D-30) concatenates the parts' scripts
set -euo pipefail
ID=$1
[ -f docs/history/tasks/$ID.verify.sh ] && grep -q . docs/history/tasks/$ID.verify.sh 2>/dev/null && ! grep -q "^$ID	" docs/history/tasks/merges.tsv && { echo docs/history/tasks/$ID.verify.sh; exit 0; }
parts=$(awk -F'\t' -v id="$ID" '$1==id {print $2}' docs/history/tasks/merges.tsv | tr ',' ' ')
[ -z "$parts" ] && { [ -f docs/history/tasks/$ID.verify.sh ] && echo docs/history/tasks/$ID.verify.sh; exit 0; }
mkdir -p .orchestrate; OUT=.orchestrate/$ID.verify.sh; echo 'set -e' > "$OUT"
[ -f docs/history/tasks/$ID.verify.sh ] && { echo "# --- task $ID"; echo "("; cat docs/history/tasks/$ID.verify.sh; echo ")"; } >> "$OUT"
for p in $parts; do [ "$p" = "$ID" ] && continue; [ -f docs/history/tasks/$p.verify.sh ] && { echo "# --- part $p"; echo "("; cat docs/history/tasks/$p.verify.sh; echo ")"; } >> "$OUT"; done
grep -q . "$OUT" && echo "$OUT" || true
