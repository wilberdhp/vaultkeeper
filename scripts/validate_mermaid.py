#!/usr/bin/env python3
"""Extrae los bloques mermaid de los docs de VaultKeeper y los valida con mmdc."""
import re
import subprocess
import sys
from pathlib import Path

DOCS = Path("/home/z/my-project/download/vaultkeeper")
OUT = Path("/tmp/mermaid_check")
OUT.mkdir(exist_ok=True)

blocks = []
for md in sorted(DOCS.rglob("*.md")):
    text = md.read_text(encoding="utf-8")
    for i, m in enumerate(re.finditer(r"```mermaid\n(.*?)```", text, re.DOTALL)):
        blocks.append((md.name, i + 1, m.group(1)))

print(f"Encontrados {len(blocks)} diagramas mermaid\n")
ok = True
for name, idx, code in blocks:
    mmd = OUT / f"{name.replace('.md', '')}_{idx:02d}.mmd"
    svg = mmd.with_suffix(".svg")
    mmd.write_text(code, encoding="utf-8")
    r = subprocess.run(
        ["mmdc", "-i", str(mmd), "-o", str(svg), "-b", "transparent"],
        capture_output=True, text=True, timeout=120,
    )
    status = "OK " if r.returncode == 0 else "FALLO"
    if r.returncode != 0:
        ok = False
        err = (r.stderr or r.stdout).strip().splitlines()
        err = [l for l in err if "Input:" not in l and "Output:" not in l][:6]
        detail = "\n      ".join(err)
    else:
        size = svg.stat().st_size if svg.exists() else 0
        detail = f"svg={size} bytes"
    print(f"[{status}] {mmd.name} — {detail}")

sys.exit(0 if ok else 1)
