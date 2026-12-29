#!/usr/bin/env bash
# Construit et teste une branche dans un dossier À PART : le site en ligne
# (dossier, PM2, base de données) n'est pas modifié.
# Usage, depuis le dossier du site : bash scripts/vps-test-branch.sh [branche]
set -euo pipefail

BRANCH="${1:-claude/interactive-lessons-and-import}"
SITE="$(git rev-parse --show-toplevel)"
TEST="${SITE}-test"
PORT=3005
LOG="$(mktemp)"

cd "$SITE"
echo "==> Fetching $BRANCH"
git fetch -q origin "$BRANCH"
if [ -e "$TEST" ]; then
  git -C "$TEST" checkout -q --detach FETCH_HEAD 2>/dev/null || git -C "$TEST" checkout -q --detach "$(git rev-parse FETCH_HEAD)"
else
  git worktree add -q --detach "$TEST" FETCH_HEAD
fi
for file in .env .env.local .env.production .env.production.local; do
  if [ -f "$SITE/$file" ]; then cp -p "$SITE/$file" "$TEST/$file"; fi
done

cd "$TEST"
echo "==> Installing (a few minutes)"
npm ci --include=dev --no-audit --no-fund >"$LOG" 2>&1 || { tail -30 "$LOG"; echo "RESULT: install failed"; exit 1; }
echo "==> Tests"
npm test >"$LOG" 2>&1 || { tail -40 "$LOG"; echo "RESULT: tests failed"; exit 1; }
echo "==> Building (a few minutes)"
npm run build >"$LOG" 2>&1 || { tail -40 "$LOG"; echo "RESULT: build failed"; exit 1; }

node node_modules/next/dist/bin/next start -H 127.0.0.1 -p "$PORT" >"$LOG" 2>&1 &
SERVER=$!
trap 'kill "$SERVER" 2>/dev/null || true' EXIT
sleep 8

FAILED=0
check() {
  local page
  page="$(curl -sS --max-time 60 -w '\n%{http_code}' "http://127.0.0.1:${PORT}$1" | tr -d "\000" || true)"
  if [ "${page##*$'\n'}" = "200" ] && grep -qF -- "$2" <<<"$page"; then
    echo "OK    $1"
  else
    echo "FAIL  $1 (HTTP ${page##*$'\n'})"
    FAILED=1
  fi
}

echo "==> Checking pages"
check /quiz/ap-precalculus-free-response-questions-quiz-35 'AP Precalculus FRQ Practice Set 35'
check /quiz/course/ACT-Math-Qbank/topic/trigonometry 'ACT Math Trigonometry Practice'
check /quiz/course/grade-1 'Grade 1 Math'
check /quiz/lesson/grade-2-skip-counting 'lesson-document'
check /quiz/lesson/grade-2-skip-counting/interactive 'lesson-frame'
check /sitemap.xml '/topic/'
check /worksheets/perimeter-grade-3-worksheet.pdf '%PDF'

if [ "$FAILED" = 0 ]; then echo "RESULT: all good"; else tail -20 "$LOG"; echo "RESULT: some pages failed"; fi
