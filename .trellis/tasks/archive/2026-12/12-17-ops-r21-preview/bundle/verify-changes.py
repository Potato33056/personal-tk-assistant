"""Check the two complete local releases without reading any browser profile."""
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile

base = Path(__file__).resolve().parent
assert base.name == 'ops-1217-r21' and base.parent.name == 'reports'
paths = [base.parent / 'ops-1217-r20' / 'out', base / 'out']
versions = [b'0.2.118.20', b'0.2.118.21']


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
assert not changed
previews = [preview(p) for p in paths]
previous,current=previews
assert previous.keys()-current.keys()=={'operations-service/sample-shops.mjs'}
assert current.keys()-previous.keys()=={'operations-service/preview-shops.mjs','operations-service/web-sample-sheet.js'}
previous.pop('operations-service/sample-shops.mjs')
for name in ('preview-shops.mjs','web-sample-sheet.js'):
    assert current.pop('operations-service/'+name)==sha256((base/'build'/'operations-service'/name).read_bytes()).digest()
changed = different(*previews)
print('Preview files compared:', len(previews[0]), changed)
assert changed == sorted('operations-service/' + name for name in (
    'start-preview.mjs', 'server.mjs', 'web.js', 'web.css', 'web-csv.js', 'web-table.js', 'web-money.js',
    'web-products.js', 'web-dashboard.js', 'web-finance.js'
))
