#!/usr/bin/env python3
"""Copy repository inputs, run hooks, then apply deployment exclusions.
Usage: tools/prepare-deploy.py OUTPUT (OUTPUT must not already exist)
Pages artifact is OUTPUT/src. Source files are never cleaned or rendered in place.
Only repository-owned hooks should be run: they execute arbitrary trusted code.
"""
import os
from pathlib import Path
import shutil
import subprocess
import sys

repo = Path(__file__).resolve().parent.parent
out = Path(sys.argv[1]).resolve()
if out.exists() or out == repo or out in repo.parents:
    raise SystemExit('Output must be a new staging directory, not the source or its ancestor')
files = subprocess.check_output(['git', '-C', str(repo), 'ls-files', '-z', '--cached', '--others', '--exclude-standard']).split(b'\0')
for item in files:
    if not item: continue
    rel = Path(os.fsdecode(item))
    source = repo / rel
    if source.is_symlink(): raise SystemExit(f'Symlink not permitted: {rel}')
    if not source.is_file(): continue
    destination = out / rel
    destination.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(source, destination)
subprocess.run([sys.executable, str(repo / 'tools/run-deploy-hooks.py'), str(out)], check=True)
subprocess.run([sys.executable, str(repo / 'tools/apply-deploy-ignore.py'), str(out)], check=True)
if not (out / 'src/index.html').is_file(): raise SystemExit('Missing Pages index')
print(f'Pages artifact: {out / "src"}')
