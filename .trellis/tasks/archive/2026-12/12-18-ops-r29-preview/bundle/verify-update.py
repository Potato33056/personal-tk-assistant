from pathlib import Path
import hashlib,zipfile
base=Path(__file__).resolve().parent
check=base/'check'
def snapshot(folder):
    return {f.relative_to(folder).as_posix():hashlib.sha256(f.read_bytes()).digest() for f in folder.rglob('*') if f.is_file()}
for v,source in [(6,'ops-1215-r6')]+[(n,f'ops-1216-r{n}') for n in range(7,13)]+[(n,f'ops-1217-r{n}') for n in range(13,27)]+[(27,'ops-1218-r27'),(28,'ops-1218-r28')]:
    root=check/f'old-{v}'
    backups=list(root.glob('dist.backup-*'))
    assert len(backups)==1
    with zipfile.ZipFile(base.parent/source/'out/TK-assistant-latest.zip') as old:
        previous={i.filename[5:]:hashlib.sha256(old.read(i)).digest() for i in old.infolist() if not i.is_dir()}
    assert snapshot(root/'dist')==snapshot(check/'manual/dist')
    assert snapshot(backups[0])==previous
    print(f'R{v} backup and R29 updated files byte checks passed',len(previous),len(snapshot(root/'dist')))
