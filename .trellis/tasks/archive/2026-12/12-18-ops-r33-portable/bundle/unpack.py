"""Verify the original archive and prepare an unused copy for one-click local use."""
from runtime import here,root,check
from hashlib import file_digest
from zipfile import ZipFile
import sys,re
tag=sys.argv[1]
assert re.fullmatch('[a-z0-9-]{1,20}',tag)
base=here/tag
archive=base/'星轨-0.2.118.33-运营中心与新版商品工作台-离线体验包.zip'
checksum=(base/'SHA256SUMS.txt').read_text('utf8').split()[0]
assert checksum=='8cdc81489c3349c2497f0469f94098c47bab7222c5ce1ff177635ab7785af9c1'
with archive.open('rb') as handle:
    assert file_digest(handle,'sha256').hexdigest()==checksum
target=base/'直接体验'
assert not target.exists() and target.resolve().parent==base.resolve()
with ZipFile(archive) as z:
    check(z)
    all_names=set(z.namelist())
    assert all((target/n).resolve().is_relative_to(target.resolve()) for n in all_names)
    assert root+'旧订单三步图解.html' in all_names and root+'启动星轨.cmd' in all_names
    assert root+'旧订单匹配练习.html' in all_names and len(all_names)==1368
    target.mkdir(exist_ok=False)
    z.extractall(target)
    for n in all_names:
        with z.open(n) as actual,(target/n).open('rb') as written:
            assert file_digest(actual,'sha256').digest()==file_digest(written,'sha256').digest(),n
    assert len(all_names)==sum(p.is_file() for p in target.rglob('*'))
    assert not (target/root/'模拟导出').exists() and not (target/root/'程序/preview/本机模拟数据').exists()
print(len(all_names),checksum,target/root)
