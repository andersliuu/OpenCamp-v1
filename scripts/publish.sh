#!/bin/sh
# Publishes the last commit to GitHub Pages, then checks the live site. It builds from a clean copy of the commit, so nothing personal or unfinished can slip in.
# --force deploys afresh even when nothing changed: for when GitHub serves damaged files.
set -eu
root=$(git rev-parse --show-toplevel)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/src"
git -C "$root" archive HEAD | tar -x -C "$tmp/src"
ln -s "$root/node_modules" "$tmp/src/node_modules"
(cd "$tmp/src" && npm test && npm run build)
git clone -q --depth 1 --branch gh-pages "$(git -C "$root" remote get-url origin)" "$tmp/site"
cd "$tmp/site"
git rm -rq .
cp -R "$tmp/src/dist/." .
touch .nojekyll
if find . -path ./.git -prune -o -type f -print | grep -E 'my-spots|my-places'; then echo 'Personal files in the build: nothing was published.' >&2; exit 1; fi
git add -A
empty=
if git diff --cached --quiet; then
  if [ "${1:-}" != --force ]; then echo 'Already up to date.'; exit 0; fi
  empty=--allow-empty
fi
git config user.name "$(git -C "$root" config user.name)"
git config user.email "$(git -C "$root" config user.email)"
git commit -q $empty -m "Publish $(git -C "$root" rev-parse --short HEAD)"
git push -q origin gh-pages
pushed=$(git rev-parse HEAD)
echo 'Pushed. Waiting for GitHub to deploy it...'
for i in $(seq 60); do
  [ "$(gh api 'repos/{owner}/{repo}/pages/builds/latest' --jq '.commit + " " + .status' 2>/dev/null)" = "$pushed built" ] && break
  if [ "$i" = 60 ]; then echo 'GitHub did not deploy it within 10 minutes.' >&2; exit 1; fi
  sleep 10
done
# A publish is not finished until every file arrives whole.
node "$root/scripts/check-live.ts"
