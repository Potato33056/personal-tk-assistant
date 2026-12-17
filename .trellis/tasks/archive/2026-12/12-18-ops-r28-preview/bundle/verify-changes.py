"""Check the two complete local releases without reading any browser profile."""
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile

base = Path(__file__).resolve().parent
assert base.name == 'ops-1218-r28' and base.parent.name == 'reports'
paths = [base.parent / 'ops-1218-r27' / 'out', base / 'out']
versions = [b'0.2.118.27', b'0.2.118.28']


def extension(root, version):
    files = {}
    with ZipFile(root / 'TK-assistant-latest.zip') as archive:
        for item in archive.infolist():
            if item.is_dir():
                continue
            name = item.filename
            data = archive.read(item)
            assert name.startswith('dist/') and name not in files
            if name in ('dist/manifest.json', 'dist/app.js'):
                assert version in data, name
                data = data.replace(version, b'<version>')
            files[name] = sha256(data).digest()
    return files


def preview(root):
    folder = root / 'preview'
    files = {}
    for file in folder.rglob('*'):
        assert not file.is_symlink()
        if file.is_file():
            files[file.relative_to(folder).as_posix()] = sha256(file.read_bytes()).digest()
    return files


def different(left, right):
    assert set(left) == set(right), sorted(set(left) ^ set(right))
    return sorted(k for k in left if left[k] != right[k])


addons = [extension(p, v) for p, v in zip(paths, versions)]
changed = different(*addons)
print('Extension files compared, version text normalized:', len(addons[0]), changed)
assert changed == ['dist/operations-summary-read.js', 'dist/operations-summary-sync.js'], changed
for name in changed:
    module = name.split('/')[-1]
    assert addons[1][name] == sha256((base/'build'/'src'/module).read_bytes()).digest(), module
previews = [preview(p) for p in paths]
previous,current=previews
added = sorted(set(current)-set(previous))
assert not added, added
changed = sorted(added + different(previous,{k:v for k,v in current.items() if k not in added}))
print('Preview files compared:', len(current), 'changed or added:', changed)
assert changed == sorted(['operations-service/' + name for name in (
    'start-preview.mjs','server.mjs','read-contract.mjs'
)]), changed
for name in changed:
    source = base/'start-preview.mjs' if name.endswith('/start-preview.mjs') else base/'build'/name
    assert current[name]==sha256(source.read_bytes()).digest(),name
