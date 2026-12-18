"""Rebuild a fresh R32 extension directory from the XG29 runtime plus changed files."""
from pathlib import Path
from zipfile import ZipFile
from hashlib import sha256
import json
here=Path(__file__).resolve().parent
lab=here.parent/'ops-1218-r29/lan'
addon=here.parent/'ops-1218-r32/addon.zip'
assert sha256(addon.read_bytes()).hexdigest()=='4a5d1abd2e5de91d87621779cbe4e5d9654b757d52379874d69ddbed48fbf22d'
records=[]
with ZipFile(lab/'星轨-R29-局域网联测-第二台.zip') as old,ZipFile(addon) as current:
    assert current.testzip() is None
    for key in current.namelist():
        assert key.startswith('dist/')
        name=key[5:]
        assert not set(name.split('/')) & {'.','..',''} and '\\' not in name and ':' not in name
        data=current.read(key)
        target='XG29/runner/src/'+name
        update=target not in old.namelist() or data!=old.read(target)
        records.append([name,sha256(data).hexdigest(),update])
        if update:
            print('changed',name,len(data))
            assert name.endswith(('.js','.css','.json','.html','.png'))
            dest=here/'changed'/name
            dest.parent.mkdir(parents=True,exist_ok=True)
            dest.write_bytes(data)
    assert len(records)==310
(here/'modules.json').write_text(json.dumps(records,separators=(',',':')),'utf8')
print('R32',len(records),[x[0] for x in records if x[2]])
