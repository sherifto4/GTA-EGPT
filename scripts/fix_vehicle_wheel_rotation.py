from pathlib import Path
import re
import textwrap

path = Path("REDLINE-X-EGYPT-WORLD-v35.html")
s = path.read_text(encoding="utf-8")

# The wheel updater is called by updateWorld(), so it must live in the
# same top-level module scope, not inside loadCairoCars().
pattern = re.compile(
    r"  function wheelState\\(node\\)\\{.*?\\n  \\}\\n"
    r"  function spinWheel\\(w,distance,steer=0\\)\\{.*?\\n  \\}",
    re.S,
)
matches = list(pattern.finditer(s))
if len(matches) != 1:
    raise SystemExit(f"Expected exactly one nested wheel helper block, found {len(matches)}")
helpers = textwrap.dedent(matches[0].group(0))
s = s[:matches[0].start()] + s[matches[0].end():]

anchor = "async function loadCairoCars(){"
if s.count(anchor) != 1:
    raise SystemExit("Could not uniquely locate loadCairoCars()")
if "function spinWheel(" in s:
    raise SystemExit("spinWheel still exists after extracting nested helper")
s = s.replace(anchor, helpers + "\\n" + anchor, 1)

# Confirm the helper is now at module scope before the loader declaration.
if s.index("function spinWheel(") > s.index(anchor):
    raise SystemExit("spinWheel is still nested inside loadCairoCars()")
if s.count("function spinWheel(") != 1:
    raise SystemExit("Expected one module-scope spinWheel declaration")

path.write_text(s, encoding="utf-8")
print("Moved wheelState/spinWheel to module scope for player and all traffic.")
