"""Check the two complete local releases without reading any browser profile."""
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile

base = Path(__file__).resolve().parent
assert base.name == 'ops-1218-r27' and base.parent.name == 'reports'
paths = [base.parent / 'ops-1217-r26' / 'out', base / 'out']
versions = [b'0.2.118.26', b'0.2.118.27']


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
assert not changed, changed
previews = [preview(p) for p in paths]
previous,current=previews
added = sorted(set(current)-set(previous))
assert not added, added
changed = sorted(added + different(previous,{k:v for k,v in current.items() if k not in added}))
print('Preview files compared:', len(current), 'changed or added:', changed)
assert changed == sorted(['operations-service/' + name for name in (
    'start-preview.mjs','server.mjs','advertising-connections.mjs','product-risk.mjs',
    'selection-samples.mjs','web-csv.js','web-demo-finance.js','web-money.js','web-product-model.js',
    'web-products.js','web-selection-list.js','web-selection-source-model.js','web-selection-sources.js'
)]), changed
for name in changed:
    source = base/'start-preview.mjs' if name.endswith('/start-preview.mjs') else base/'build'/name
    assert current[name]==sha256(source.read_bytes()).digest(),name
