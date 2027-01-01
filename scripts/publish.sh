#!/bin/sh
# Publishes the last commit to GitHub Pages, then checks the live site. It builds from a clean copy of the commit, so nothing personal or unfinished can slip in.
# --force deploys afresh even when nothing changed: for when GitHub serves damaged files.
# --snapshot YYYY-MM-DD publishes with the data of that day's snapshot, to put an older one back.
set -eu
root=$(git rev-parse --show-toplevel)
# The build happens in a bare copy, outside any repository, so gh is told which one this is.
GH_REPO=$(cd "$root" && gh repo view --json nameWithOwner --jq .nameWithOwner)
export GH_REPO
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
force= snapshot=latest
while [ $# -gt 0 ]; do
  case "$1" in
    --force) force=1 ;;
    --snapshot) snapshot=$2; shift ;;
    *) echo "Unknown option: $1" >&2; exit 1 ;;
  esac
  shift
done
mkdir "$tmp/src"
git -C "$root" archive HEAD | tar -x -C "$tmp/src"
ln -s "$root/node_modules" "$tmp/src/node_modules"
# The data comes from a snapshot (see the README): the newest, so that publishing code never puts older data back, or the one named.
# Before there is any snapshot, it is the data in the commit.
if [ "$snapshot" != latest ] || [ -n "$(node "$root/scripts/snapshot.ts" list | grep '^data-')" ]; then
  (cd "$tmp/src" && node "$root/scripts/snapshot.ts" restore "$snapshot" .)
fi
(cd "$tmp/src" && npm test && npm run build)
git clone -q --depth 1 --branch gh-pages "$(git -C "$root" remote get-url origin)" "$tmp/site"
cd "$tmp/site"
git rm -rq . ':!nevada' # the Nevada edition is published there by its own branch
cp -R "$tmp/src/dist/." .
touch .nojekyll
if find . -path ./.git -prune -o -type f -print | grep -E 'my-spots|my-places'; then echo 'Personal files in the build: nothing was published.' >&2; exit 1; fi
git add -A
empty=
if git diff --cached --quiet; then
  if [ -z "$force" ]; then echo 'Already up to date.'; exit 0; fi
  empty=--allow-empty
fi
git config user.name "$(git -C "$root" config user.name)"
git config user.email "$(git -C "$root" config user.email)"
git commit -q $empty -m "Publish $(git -C "$root" rev-parse --short HEAD)"
git push -q origin gh-pages
# A push made with a workflow's own token starts no Pages build, so ask for one. A push from a computer does.
if [ -n "${GITHUB_ACTIONS:-}" ]; then
  gh api -X POST 'repos/{owner}/{repo}/pages/builds' >/dev/null || echo 'Could not ask GitHub for a Pages build (does the job have "pages: write"?). Waiting in case one starts anyway.' >&2
fi
pushed=$(git rev-parse HEAD)
echo 'Pushed. Waiting for GitHub to deploy it...'
for i in $(seq 60); do
  [ "$(gh api 'repos/{owner}/{repo}/pages/builds/latest' --jq '.commit + " " + .status' 2>/dev/null)" = "$pushed built" ] && break
  if [ "$i" = 60 ]; then echo 'GitHub did not deploy it within 10 minutes.' >&2; exit 1; fi
  sleep 10
done
# A publish is not finished until every file arrives whole.
node "$root/scripts/check-live.ts"
