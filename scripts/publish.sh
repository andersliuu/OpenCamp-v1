#!/bin/sh
# Publishes the last commit to GitHub Pages. It builds from a clean copy of the commit, so nothing personal or unfinished can slip in.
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
if git diff --cached --quiet; then echo 'Already up to date.'; exit 0; fi
git config user.name "$(git -C "$root" config user.name)"
git config user.email "$(git -C "$root" config user.email)"
git commit -qm "Publish $(git -C "$root" rev-parse --short HEAD)"
git push -q origin gh-pages
echo 'Published. GitHub needs a minute or two to show it.'
