"""Compare both copies of the plain text checklist with the committed list."""
from pathlib import Path
import hashlib,re
from zipfile import ZipFile
base = Path(__file__).resolve().parent
bundle = base/'星轨-0.2.118.29-运营中心测试-更新整包.zip'
name = 'Xinggui-R29/星轨-未结64项.txt'
with ZipFile(bundle) as binary:
    data = binary.read(name)
    addon = binary.read('Xinggui-R29/TK-assistant-latest.zip')
    assert data == (base/'check'/name).read_bytes()
    assert (base/'build/notes/operations-inventory.xlsx').read_bytes() == binary.read('Xinggui-R29/星轨-206项核对表.xlsx')
for line in (base/'SHA256SUMS.txt').read_text('utf8').splitlines():
    sha, key = line.split('  ')
    assert key in (bundle.name,'TK-assistant-latest.zip')
    assert hashlib.sha256(bundle.read_bytes() if key == bundle.name else addon).hexdigest() == sha
content = data.decode('utf-8-sig')
assert '\n' not in content.replace('\r\n','')
assert '..\\' not in content and 'C:/' not in content and '](#' not in content
source = (base/'build/notes/operations-open.md').read_text('utf8')
expected = {c[0]:c[1:] for row in source.splitlines() if re.match(r'^\| \d{2,3} \|',row)
            for c in [[x.strip() for x in row.strip('|').split('|')]]}
items = {}
for row in content.splitlines():
    if row.startswith('【'):
        progress = row[1:].split(' · ')[0]
    elif re.match(r'^\d{2,3}　',row):
        n, title = row.split('　',1)
        assert n not in items
        items[n] = [title,progress]
    elif row.startswith(('　已验内容　','　还缺什么　')):
        items[n].append(row.split('　',2)[2])
assert len(items)==64 and expected==items
assert [int(n) for n in items if items[n][1]=='缺少原版依据']==[74,76,81,82,83,84,85,90,94,95,154,181,206]
assert [int(n) for n in items if items[n][1]=='尚未实现']==[80]
print('Verified 64 unique rows, all status, evidence and missing details, 13 evidence gaps, both digests and workbook.')
