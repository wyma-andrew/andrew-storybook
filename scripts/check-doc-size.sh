#!/bin/sh
# Called by .git/hooks/pre-commit. Limits and reasons: history/project-documentation.md
status=0
check() {
  git diff --cached --quiet --diff-filter=AM -- "$1" && return
  size=$(git cat-file -s ":$1")
  if [ "$size" -gt "$2" ]; then
    echo "pre-commit: $1 is $size bytes, limit $2." >&2
    echo "Replace outdated lines or move detail to history/. Do not raise the limit without the user's approval." >&2
    status=1
  fi
}
check PROJECT_MEMORY.md 16000
check ARCHITECTURE.md 40000
exit $status
