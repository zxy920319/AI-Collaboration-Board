"""Verify a candidate's exact file inventory, archive it, and record its identity."""
from pathlib import Path
from datetime import date
import hashlib
import json
import sys
import zipfile

root = Path(sys.argv[1]).resolve()
packages = (Path.cwd() / 'dist/packages').resolve()
assert root.parent == packages and root.is_dir()
manifest_bytes = (root / 'package-manifest.json').read_bytes()
manifest = json.loads(manifest_bytes)
sha = lambda value: hashlib.sha256(value).hexdigest()
for item in manifest['files']:
    file = root / item['path']
    assert file.resolve().is_relative_to(root)
    assert file.stat().st_size == item['bytes']
    assert sha(file.read_bytes()) == item['sha256'], str(file)
for item in manifest['source_files']:
    file = root / 'source-snapshot' / item['path']
    assert file.resolve().is_relative_to(root / 'source-snapshot')
    assert sha(file.read_bytes()) == item['sha256'], str(file)
day = date.fromisoformat(sys.argv[3]) if len(sys.argv) > 3 else date(2026, 12, 7)
archive = packages / ('AI-Collaboration-Board-0.1.0-candidate-' + day.strftime('%Y%m%d') + '-' + root.name.rsplit('-', 1)[1] + '-win-x64.zip')
assert not archive.exists(), 'Preserve existing candidate archives'
with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED, compresslevel=5) as output:
    for file in sorted(root.rglob('*')):
        if file.is_file():
            output.write(file, (Path(root.name) / file.relative_to(root)).as_posix())
with zipfile.ZipFile(archive) as output:
    assert output.testzip() is None
report = dict(date=day.isoformat(), package_zip=str(archive), package_sha256=sha(archive.read_bytes()), package_bytes=archive.stat().st_size, candidate=str(root), manifest_sha256=sha(manifest_bytes), unsigned=True, archive_crc='pass', packaged_file_checks=len(manifest['files']), source_snapshot_checks=len(manifest['source_files']))
serialized = json.dumps(report, indent=2) + '\n'
(Path('experiments/dev-32/evidence') / (sys.argv[2] + '-package-' + day.isoformat() + '.json')).write_text(serialized, encoding='utf-8')
if len(sys.argv) <= 3:
    Path('tmp/clean-vm-job.json').write_text(serialized, encoding='utf-8')
print(serialized)
