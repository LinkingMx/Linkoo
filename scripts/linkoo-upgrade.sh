#!/bin/sh
# Guided Linkoo upgrade to an upstream Nod release tag.
# Usage: scripts/linkoo-upgrade.sh <nod-vX.Y.Z>
#        scripts/linkoo-upgrade.sh --continue   (after resolving and committing the merge)
# Env:   BASE_BRANCH (default main)
set -eu

cd "$(dirname "$0")/.."
BASE="${BASE_BRANCH:-main}"
STATE_DIR="$(git rev-parse --git-dir)"
STATE="$STATE_DIR/linkoo-upgrade-state"

die() {
  printf 'error: %s\n' "$*" >&2
  exit 1
}

node_ok() {
  command -v node >/dev/null 2>&1 || return 1
  node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>24||(a===24&&b>=21)?0:1)'
}

run_node() {
  if node_ok; then
    "$@"
  else
    printf '(local node is older than 24.21, running in Docker)\n'
    docker run --rm -m 3g -v "$PWD":/w -v linkoo-nm:/w/node_modules -w /w \
      node:24.21.0-bookworm-slim "$@"
  fi
}

group_conflicts() {
  conflicts="$(git diff --name-only --diff-filter=U)"
  printf '\nConflicted files:\n'
  printf '\n  Translation files (src/shared/locales, i18n):\n'
  printf '%s\n' "$conflicts" | grep -E '^src/shared/(locales/|i18n)|^tests/i18n' | sed 's/^/    /' || true
  printf '\n  Brand files (CSS, theme, fonts, brand components, desktop identity, NOTICE):\n'
  printf '%s\n' "$conflicts" | grep -E '\.css$|theme|^public/|brand\.tsx|motion\.tsx|^desktop/(package\.json|scripts/build-app)|^NOTICE|^index\.html|main\.tsx' | sed 's/^/    /' || true
  printf '\n  Docs:\n'
  printf '%s\n' "$conflicts" | grep -E '^docs/|\.mdx?$' | grep -vE '^vault/' | sed 's/^/    /' || true
  printf '\n  Other (logic):\n'
  printf '%s\n' "$conflicts" |
    grep -vE '^src/shared/(locales/|i18n)|^tests/i18n|\.css$|theme|^public/|brand\.tsx|motion\.tsx|^desktop/(package\.json|scripts/build-app)|^NOTICE|^index\.html|main\.tsx|^docs/|\.mdx?$' |
    sed 's/^/    /' || true
}

print_rules() {
  cat <<'EOF'

Resolution rules
  1. Logic and prompts: keep upstream's new logic AND re-apply our t()/tc()/tn() wrap
     on every visible string you touch. New English text goes in as the key.
  2. Brand and CSS: keep ours (theme.css tokens, linking*.css, fonts, Linkoo naming,
     desktop productName and bundle id, NOTICE credit). Take upstream only for new
     structure, then restyle through tokens or linking.css.
  3. Docs: take upstream, then re-apply Linkoo naming where we had changed it.
  4. Translation files under src/shared/locales/es-MX never conflict; only add to them.

Then: git add <files> && git commit, and run: scripts/linkoo-upgrade.sh --continue
rerere is on, so the resolutions you commit are replayed on the next upgrade.
EOF
}

post_merge() {
  before="$1"
  tag="$2"
  printf '\n== Checks ==\n'
  changed="$(git diff --name-only --diff-filter=d "$before" HEAD | grep -E '^(src|tests|scripts|desktop|index\.html)' | grep -E '\.(ts|tsx|css|json|mjs|html)$' | grep -v ' ' || true)"
  fail=0
  if [ -n "$changed" ]; then
    # shellcheck disable=SC2086
    run_node node_modules/.bin/prettier --check $changed || fail=1
  fi
  run_node node_modules/.bin/oxlint || fail=1
  run_node node_modules/.bin/tsx --test tests/i18n.test.ts tests/linkoo-brand.test.ts || fail=1

  printf '\n== i18n audit (changes since %s) ==\n' "$before"
  git diff -U0 --no-color "$before" -- src >.linkoo-audit.diff
  run_node node_modules/.bin/tsx scripts/linkoo-i18n-audit.ts --since "$before" --diff .linkoo-audit.diff || fail=1
  rm -f .linkoo-audit.diff

  [ "$fail" -eq 0 ] || printf '\nSome checks failed. Fix them, commit, and rerun with --continue.\n'
  cat <<EOF

Next steps
  1. Translate what the audit lists: wrap visible strings in t()/tc()/tn() and add Spanish to
     src/shared/locales/es-MX/*.ts. Drop stale keys that upstream reworded.
  2. Full tests in Docker (see CLAUDE.md):
     docker run --rm -m 2g -v "\$PWD":/w -v linkoo-nm:/w/node_modules -w /w node:24.21.0-bookworm-slim node_modules/.bin/tsx --test tests/*.test.ts
     Baseline web failures for 0.10.8 are 13; compare against that.
  3. Back up the running stack: nod/deployment/self-host/backup.sh (or deployment/self-host/backup.sh)
  4. Rebuild and smoke test locally, merge upgrade/$tag into $BASE, then deploy to the VPS.
EOF
  rm -f "$STATE"
  [ "$fail" -eq 0 ]
}

if [ "${1:-}" = "--continue" ]; then
  [ -f "$STATE" ] || die "no upgrade in progress (state file missing)"
  [ ! -f "$STATE_DIR/MERGE_HEAD" ] || die "merge still in progress: commit your resolution first"
  git diff --name-only --diff-filter=U | grep -q . && die "unresolved conflicts remain"
  before="$(sed -n 1p "$STATE")"
  tag="$(sed -n 2p "$STATE")"
  post_merge "$before" "$tag"
  exit $?
fi

TAG="${1:-}"
[ -n "$TAG" ] || die "usage: $0 <nod-vX.Y.Z> | --continue"

[ -z "$(git status --porcelain --untracked-files=no)" ] || die "working tree is not clean"

git config rerere.enabled true
git config rerere.autoUpdate true

printf 'Fetching upstream tags\n'
git fetch upstream --tags
git rev-parse --verify --quiet "refs/tags/$TAG^{commit}" >/dev/null || die "tag $TAG not found after fetch"

git rev-parse --verify --quiet "refs/heads/$BASE" >/dev/null || die "base branch $BASE not found"
BRANCH="upgrade/$TAG"
git rev-parse --verify --quiet "refs/heads/$BRANCH" >/dev/null && die "branch $BRANCH already exists"

git checkout -b "$BRANCH" "$BASE"
BEFORE="$(git rev-parse HEAD)"
printf '%s\n%s\n' "$BEFORE" "$TAG" >"$STATE"

printf 'Merging %s into %s\n' "$TAG" "$BRANCH"
if ! git merge --no-ff -m "Merge $TAG into Linkoo" "$TAG"; then
  if [ -z "$(git diff --name-only --diff-filter=U)" ]; then
    printf '\nrerere resolved every conflict. Review with git diff --cached, commit, then run: %s --continue\n' "$0"
  else
    group_conflicts
    print_rules
  fi
  exit 1
fi

post_merge "$BEFORE" "$TAG"
