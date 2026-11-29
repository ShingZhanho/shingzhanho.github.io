#!/usr/bin/env python3
"""Run trusted src/ .deploy-hook shebang files, deepest first.
Usage: run-deploy-hooks.py STAGED_REPOSITORY
CWD is each hook's parent; DEPLOY_ROOT identifies the staged repository.
Ties are lexical. Discovery is frozen before execution. Failure stops the build.
Symlinks are rejected to prevent escaping the staging tree.
"""
import os
from pathlib import Path
import subprocess
import sys

def run(root):
    root = Path(root).resolve(strict=True)
    scope = root / "src"
    if scope.is_symlink() or not scope.is_dir():
        raise ValueError("Expected a real src directory in the staged repository")
    hooks = []
    for directory, dirs, files in os.walk(scope, followlinks=False):
        dirs[:] = sorted(d for d in dirs if d != '.git')
        for name in dirs + files:
            if (Path(directory) / name).is_symlink():
                raise ValueError(f'Symlink not permitted: {Path(directory) / name}')
        if '.deploy-hook' in files:
            hooks.append(Path(directory) / '.deploy-hook')
    for hook in sorted(hooks, key=lambda p: (-len(p.relative_to(root).parts), p.relative_to(root).as_posix())):
        if not hook.read_bytes().startswith(b'#!'):
            raise ValueError(f'Hook must start with a shebang: {hook}')
        hook.chmod(hook.stat().st_mode | 0o100)
        print(f'Hook: {hook.relative_to(root)}', flush=True)
        subprocess.run([str(hook)], cwd=hook.parent, env={**os.environ, 'DEPLOY_ROOT': str(root)}, check=True)

if __name__ == '__main__':
    run(sys.argv[1])
