#!/usr/bin/env python3
"""Static safety checks for DentiApp2 before GitHub Pages deployment."""
from html.parser import HTMLParser
from pathlib import Path
import json, subprocess, tempfile, sys

ROOT = Path(__file__).resolve().parents[1]
HTML_FILES = [ROOT / "index.html"] + sorted((ROOT / "apps").glob("*/index.html"))
JSON_FILES = [ROOT / "manifest.json"] + list(ROOT.glob("apps/*/manifest.json"))

class PageParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.scripts = []
        self.local_scripts = []
        self._script = None
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "script":
            self._script = {"attrs": attrs, "body": ""}
            src = attrs.get("src")
            if src and not src.startswith(("http://", "https://", "//", "data:")):
                self.local_scripts.append(src)
    def handle_data(self, data):
        if self._script is not None:
            self._script["body"] += data
    def handle_endtag(self, tag):
        if tag == "script" and self._script is not None:
            self.scripts.append(self._script)
            self._script = None

errors = []
checked_scripts = 0
for file in HTML_FILES:
    parser = PageParser()
    parser.feed(file.read_text(encoding="utf-8"))
    for src in parser.local_scripts:
        clean = src.split("?", 1)[0].split("#", 1)[0]
        target = (file.parent / clean).resolve()
        if not target.exists():
            errors.append(f"{file.relative_to(ROOT)}: missing script {src}")
    for index, item in enumerate(parser.scripts):
        attrs, body = item["attrs"], item["body"].strip()
        if not body or attrs.get("type", "").lower() in ("text/babel", "application/json", "application/ld+json"):
            continue
        with tempfile.NamedTemporaryFile("w", suffix=".js", encoding="utf-8", delete=False) as temp:
            temp.write(body)
            temp_path = Path(temp.name)
        result = subprocess.run(["node", "--check", str(temp_path)], text=True, capture_output=True)
        temp_path.unlink(missing_ok=True)
        checked_scripts += 1
        if result.returncode:
            errors.append(f"{file.relative_to(ROOT)} inline script #{index}: {result.stderr.strip()}")

for file in JSON_FILES:
    try:
        json.loads(file.read_text(encoding="utf-8"))
    except Exception as exc:
        errors.append(f"{file.relative_to(ROOT)}: invalid JSON: {exc}")

for file in (ROOT / "core").glob("*.js"):
    result = subprocess.run(["node", "--check", str(file)], text=True, capture_output=True)
    if result.returncode:
        errors.append(f"{file.relative_to(ROOT)}: {result.stderr.strip()}")

if errors:
    print("DentiApp2 validation failed:")
    print("\n".join(f"- {e}" for e in errors))
    sys.exit(1)
print(f"DentiApp2 validation passed: {len(HTML_FILES)} HTML pages, {checked_scripts} inline scripts, {len(JSON_FILES)} JSON manifests and core JavaScript syntax.")
