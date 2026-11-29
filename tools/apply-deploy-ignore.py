#!/usr/bin/env python3
"""Delete ignored paths under STAGED_REPOSITORY/src using Git's actual gitignore semantics.
Usage: apply-deploy-ignore.py STAGED_REPOSITORY [--dry-run]
.deploy-ignore files are relative to their containing directory. Nested overrides,
!, /, **, escaping and ignored-parent behaviour match Git. Normal .gitignore files
and global Git exclusions do not affect this operation. Use only on staging data.
"""
import argparse
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

def apply(root, dry_run=False):
    root = Path(root).resolve(strict=True)
    if (root / '.git').exists():
        raise ValueError('Refusing to clean a Git checkout; pass a staging copy')
    scope = root / "src"
    if scope.is_symlink() or not scope.is_dir():
        raise ValueError("Expected a real src directory in the staged repository")
    paths = []
    with tempfile.TemporaryDirectory(prefix='deploy-ignore-') as temp:
        matcher = Path(temp)
        subprocess.run(['git', 'init', '-q', str(matcher)], check=True)
        for directory, dirs, files in os.walk(scope, followlinks=False):
            relative = Path(directory).relative_to(scope)
            target = matcher / relative
            target.mkdir(parents=True, exist_ok=True)
            if '.deploy-ignore' in files:
                shutil.copyfile(Path(directory) / '.deploy-ignore', target / '.gitignore')
            for name in dirs + files:
                p = Path(directory) / name
                if p.is_symlink():
                    raise ValueError(f'Symlink not permitted: {p}')
                paths.append(p.relative_to(scope).as_posix())
        result = subprocess.run(['git', '-c', 'core.excludesFile=/dev/null', '-C', str(matcher),
                                 'check-ignore', '--no-index', '-z', '--stdin'],
                                input=b''.join(os.fsencode(p)+b'\0' for p in paths), capture_output=True)
        if result.returncode not in (0, 1):
            raise RuntimeError(result.stderr.decode())
        ignored = [os.fsdecode(p) for p in result.stdout.split(b'\0') if p]
    for relative in sorted(ignored, key=lambda p: (-len(Path(p).parts), p)):
        p = scope / relative
        print(('Would remove: ' if dry_run else 'Remove: ') + relative)
        if not dry_run:
            if p.is_dir(): shutil.rmtree(p)
            elif p.exists(): p.unlink()
    return ignored

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root')
    parser.add_argument('--dry-run', action='store_true')
    args = parser.parse_args()
    apply(args.root, args.dry_run)
