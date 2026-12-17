"""Check the two complete local releases without reading any browser profile."""
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile

base = Path(__file__).resolve().parent
assert base.name == 'ops-1217-r24' and base.parent.name == 'reports'
paths = [base.parent / 'ops-1217-r23' / 'out', base / 'out']
versions = [b'0.2.118.23', b'0.2.118.24']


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
new_clock = 'operations-service/web-demo-clock.js'
assert set(current) - set(previous) == {new_clock}
changed = different(previous, {k:v for k,v in current.items() if k != new_clock})
print('Preview files compared:', len(previous), 'added:', new_clock, 'changed:', changed)
assert changed == sorted(['operations-service/' + name for name in (
    'start-preview.mjs','product-risk.mjs','publishing-videos.mjs','server.mjs','web-charts.js',
    'web-dashboard.js','web-demo-violations.js','web-demo.js','web-details.js','web-filters.js',
    'web-finance.js','web-layout.css','web-overview.js','web-product-demo.js','web-product-model.js',
    'web-publishing.js','web-table.js','web-video-data.js','web-video-stats.js','web.css','web.js'
)])
for name in changed + [new_clock]:
    source = base/'start-preview.mjs' if name.endswith('/start-preview.mjs') else base/'build'/name
    assert current[name]==sha256(source.read_bytes()).digest(),name
