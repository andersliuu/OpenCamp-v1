#!/bin/sh
# usage: lh.sh <url> <outprefix> ; runs Lighthouse mobile 3 times under the shared perf lock
for i in 1 2 3; do
  flock /tmp/perf.lock npx lighthouse "$1" --quiet --only-categories=performance,accessibility,best-practices --form-factor=mobile --screenEmulation.mobile --throttling-method=simulate --chrome-flags="--headless=new --no-sandbox --disable-dev-shm-usage --enable-unsafe-swiftshader --use-angle=swiftshader --ignore-gpu-blocklist" --output=json --output-path="$2-$i.json" >/dev/null 2>&1
  node -e "const r=require('$2-$i.json'); const a=r.audits; console.log('$2',$i, 'perf',Math.round(r.categories.performance.score*100),'a11y',Math.round(r.categories.accessibility.score*100),'bp',Math.round(r.categories['best-practices'].score*100),'FCP',Math.round(a['first-contentful-paint'].numericValue),'LCP',Math.round(a['largest-contentful-paint'].numericValue),'TBT',Math.round(a['total-blocking-time'].numericValue),'CLS',a['cumulative-layout-shift'].numericValue.toFixed(3),'SI',Math.round(a['speed-index'].numericValue),'TTI',Math.round(a['interactive'].numericValue),'bytes',a['total-byte-weight'].numericValue)"
done
