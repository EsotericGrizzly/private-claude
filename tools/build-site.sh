#!/usr/bin/env bash
# Builds every project into _site/<project-name>/ plus an index page.
# Encryption (password lock) is applied afterwards by the deploy workflow.
set -euo pipefail
OUT="${1:-_site}"
rm -rf "$OUT"; mkdir -p "$OUT"
rows=""

for dir in projects/*/; do
  dir="${dir%/}"; name="$(basename "$dir")"
  [[ "$name" == _* ]] && continue   # skip _template and other _folders

  src=""
  if [[ -f "$dir/package.json" ]] && grep -q '"build"' "$dir/package.json"; then
    (cd "$dir" && { [[ -f package-lock.json ]] && npm ci || npm install; } && npm run build)
    for d in dist build out; do
      [[ -f "$dir/$d/index.html" ]] && { src="$dir/$d"; break; }
    done
  elif [[ -f "$dir/index.html" ]]; then
    src="$dir"
  fi
  if [[ -z "$src" ]]; then echo "skip: $name (no index.html to publish)"; continue; fi

  mkdir -p "$OUT/$name"
  cp -R "$src"/. "$OUT/$name"/
  rm -rf "$OUT/$name"/{node_modules,src,README.md,package.json,package-lock.json}

  title="$(grep -m1 '^# ' "$dir/README.md" 2>/dev/null | sed 's/^# //' || true)"
  [[ -z "$title" ]] && title="$name"
  rows+="<li><a href=\"./$name/\">$title</a><span>/$name/</span></li>"
  echo "built: $name"
done

[[ -z "$rows" ]] && rows="<li class=\"empty\">No published projects yet.</li>"

cat > "$OUT/index.html" <<HTML
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Projects</title>
<style>
  :root { color-scheme: light dark; }
  body { font: 16px/1.5 system-ui, -apple-system, Segoe UI, sans-serif; max-width: 640px; margin: 64px auto; padding: 0 20px; }
  h1 { font-size: 28px; margin: 0 0 24px; }
  ul { list-style: none; padding: 0; margin: 0; }
  li { display: flex; justify-content: space-between; gap: 12px; padding: 14px 0; border-bottom: 1px solid color-mix(in srgb, currentColor 15%, transparent); }
  a { font-weight: 600; color: inherit; }
  span, .empty { opacity: .6; }
</style>
</head>
<body>
<h1>Projects</h1>
<ul>$rows</ul>
</body>
</html>
HTML
touch "$OUT/.nojekyll"
