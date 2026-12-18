"""Use the revised archive independently with a new mock database and unused local port."""
from package import full,digest
from zipfile import ZipFile
from hashlib import file_digest
from revise import here
assert digest(full)==(full.parent/'SHA256SUMS.txt').read_text('utf8').split()[0]
target=here/'recheck'
target.mkdir(exist_ok=False)
with ZipFile(full) as z:
    assert all((target/n).resolve().is_relative_to(target.resolve()) for n in z.namelist())
    z.extractall(target)
    for key in z.namelist():
        with z.open(key) as stored,(target/key).open('rb') as copy:
            assert file_digest(stored,'sha256').digest()==file_digest(copy,'sha256').digest()
program=target/'Xinggui/程序'
for name in ['preview/operations-service/preview-integrated.mjs','preview/operations-service/preview-catalog.mjs','quick.mjs']:
    file=program/name
    data=file.read_bytes()
    assert data.count(b'18451') in (1,2)
    file.write_bytes(data.replace(b'18451',b'18452'))
assert not (program/'preview/本机模拟数据').exists()
print('Verified',len(z.namelist()),'entries. An isolated port avoids the user preview.')
