#!/usr/bin/env bash
# Builds every project into _site/<project-name>/ plus an index page.
# The login gate is functions/_middleware.js (Cloudflare Pages Function).
set -euo pipefail
OUT="${1:-_site}"
rm -rf "$OUT"; mkdir -p "$OUT"
rows=""
count=0

h() { sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g' -e 's/"/\&quot;/g'; }

for dir in projects/*/; do
  dir="${dir%/}"; name="$(basename "$dir")"
  [[ "$name" == _* ]] && continue   # skip _template and other _folders
  count=$((count+1))

  src=""
  if [[ -f "$dir/package.json" ]] && grep -q '"build"' "$dir/package.json"; then
    (cd "$dir" && { [[ -f package-lock.json ]] && npm ci || npm install; } && npm run build)
    for d in dist build out; do
      [[ -f "$dir/$d/index.html" ]] && { src="$dir/$d"; break; }
    done
  elif [[ -f "$dir/index.html" ]]; then
    src="$dir"
  fi

  readme="$dir/README.md"
  title="$(grep -m1 '^# ' "$readme" 2>/dev/null | sed 's/^# //' || true)"
  [[ -z "$title" ]] && title="$name"
  status="$(grep -m1 -i '^\*\*Status:\*\*' "$readme" 2>/dev/null | sed 's/^\*\*[Ss]tatus:\*\* *//' || true)"
  # first non-empty line under "## What it is"
  desc="$(awk '/^## What it is/{f=1;next} /^## /{f=0} f&&NF{print;exit}' "$readme" 2>/dev/null || true)"
  title="$(printf '%s' "$title" | h)"; status="$(printf '%s' "$status" | h)"; desc="$(printf '%s' "$desc" | h)"

  if [[ -n "$src" ]]; then
    mkdir -p "$OUT/$name"
    cp -R "$src"/. "$OUT/$name"/
    rm -rf "$OUT/$name"/{node_modules,src,README.md,package.json,package-lock.json}
    head="<a class=\"t\" href=\"./$name/\">$title</a>"; open="<a class=\"go\" href=\"./$name/\">Open →</a>"
    echo "built: $name"
  else
    head="<span class=\"t\">$title</span>"; open="<span class=\"off\">not published</span>"
    echo "listed: $name (no index.html to publish)"
  fi
  rows+="<li><div class=\"top\">$head${status:+<span class=\"st\">$status</span>}</div>${desc:+<p>$desc</p>}<div class=\"meta\"><code>/$name/</code>$open</div></li>"
done

[[ -z "$rows" ]] && rows="<li class=\"empty\">No projects yet.</li>"

cat > "$OUT/index.html" <<HTML
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Projects</title>
<style>
  :root { color-scheme: light dark; --line: color-mix(in srgb, currentColor 14%, transparent); }
  body { font: 16px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; max-width: 760px; margin: 56px auto; padding: 0 20px; }
  header { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; margin-bottom: 24px; }
  h1 { font-size: 28px; margin: 0; }
  header span, header a { opacity: .6; font-size: 14px; color: inherit; }
  ul { list-style: none; padding: 0; margin: 0; display: grid; gap: 12px; }
  li { border: 1px solid var(--line); border-radius: 14px; padding: 16px 18px; }
  .top { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; }
  .t { font-weight: 650; font-size: 18px; color: inherit; text-decoration: none; }
  a.t:hover { text-decoration: underline; }
  .st { font-size: 12px; border: 1px solid var(--line); border-radius: 99px; padding: 2px 10px; opacity: .75; white-space: nowrap; }
  p { margin: 6px 0 10px; opacity: .75; font-size: 14px; }
  .meta { display: flex; justify-content: space-between; align-items: center; font-size: 13px; }
  code { opacity: .55; }
  .go { font-weight: 600; color: inherit; }
  .off, .empty { opacity: .5; }
</style>
</head>
<body>
<header><h1>Projects</h1><span>$count project$([[ $count == 1 ]] || echo s) · <a href="/__auth/logout">Sign out</a></span></header>
<ul>$rows</ul>
</body>
</html>
HTML
touch "$OUT/.nojekyll"
