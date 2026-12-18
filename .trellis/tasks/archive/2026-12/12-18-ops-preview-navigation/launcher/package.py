"""The .31 extension is unchanged. Only the temporary launcher and its instructions differ."""
from hashlib import sha256,file_digest
from zipfile import ZipFile,ZipInfo,ZIP_DEFLATED
from shutil import copyfileobj
from revise import source,checksum,modify,here
import sys
short='启动星轨（工作台直达）.cmd'
full=here/'交付'/'星轨-R31-离线体验包-含工作台直达.zip'
patch=full.parent/'星轨-R31-工作台直达-补充入口.zip'
def digest(path):
    with path.open('rb') as h:
        return file_digest(h,'sha256').hexdigest()
def add(kit,key,data):
    entry=ZipInfo(key,(2026,12,18,13,0,0))
    entry.create_system=0
    kit.writestr(entry,data,compress_type=ZIP_DEFLATED,compresslevel=6)
def launchers(old):
    cmd=old.read('Xinggui/启动星轨.cmd')
    assert cmd.count(b'"quick.mjs"')==2
    script=modify(old.read('Xinggui/程序/quick.mjs').decode('utf8')).encode()
    assert script==(here/'quick.mjs').read_bytes()
    assert b'18452' not in script and b'18451' in script
    return {'Xinggui/'+short:cmd.replace(b'"quick.mjs"',b'"quick-nav.mjs"'),'Xinggui/程序/quick-nav.mjs':script}
if __name__=='__main__':
    assert digest(source)==checksum
    mode=sys.argv[1]
    assert mode in ['full','patch','try']
    with ZipFile(source) as old:
        parts=launchers(old)
        if mode=='patch':
            full.parent.mkdir(exist_ok=True)
            with ZipFile(patch,'x') as z:
                for key,data in parts.items():add(z,key,data)
            with ZipFile(patch) as z:
                assert z.testzip() is None and set(z.namelist())==set(parts)
                for k,v in parts.items():assert z.read(k)==v
            print('Patch',patch.stat().st_size,digest(patch))
            for k,v in parts.items():
                with (here/'lab'/k).open('xb') as out:
                    out.write(v.replace(b'18451',b'18452'))
        elif mode=='try':
            # Add new names only after a successful check, no overwrite of a user's files.
            lab=source.parent/'直接体验'
            assert lab.resolve()==lab
            keep=lab/'Xinggui'
            for key in ['星轨插件/manifest.json','启动星轨.cmd','程序/quick.mjs','程序/preview/operations-service/preview-integrated.mjs']:
                path=keep/key
                assert path.resolve()==path and path.read_bytes()==old.read('Xinggui/'+key)
            with ZipFile(patch) as z:
                for k,v in parts.items():
                    dest=lab/k
                    assert z.read(k)==v and dest.resolve()==dest and not dest.exists()
                for k,v in parts.items():
                    dest=lab/k
                    with dest.open('xb') as out:out.write(v)
                    assert dest.read_bytes()==v
            print('New shortcut at',keep/short)
        elif mode=='full':
            txt=old.read('Xinggui/使用说明.txt').decode('utf-8-sig')
            hint='3. 用完后关掉整个测试浏览器'
            assert txt.count(hint)==1
            txt=txt.replace(hint,'   可点击工作台左侧「TK运营中心」，新标签页将直接打开同一个本机站点。此入口只预填本机模拟地址和账号名。网页登录和插件登录彼此独立，退出网页后再次打开先回到访客页。\r\n'+hint)
            changed={'Xinggui/程序/quick.mjs':parts['Xinggui/程序/quick-nav.mjs'],'Xinggui/使用说明.txt':txt.encode('utf-8-sig')}
            with ZipFile(full,'x',ZIP_DEFLATED,compresslevel=3) as z:
                for key in old.namelist():
                    if key in changed:
                        add(z,key,changed[key])
                        continue
                    assert key.startswith('Xinggui/') and '..' not in key and '\\' not in key and ':' not in key
                    info=ZipInfo(key,(2026,12,18,13,0,0))
                    info.create_system=0
                    info.compress_type=ZIP_DEFLATED
                    info.compress_level=3
                    with old.open(key) as raw,z.open(info,'w') as output:
                        copyfileobj(raw,output,2**20)
            with ZipFile(full) as z:
                assert z.namelist()==old.namelist() and len(z.namelist())==1366 and z.testzip() is None
                for k in z.namelist():
                    if k in changed:assert z.read(k)==changed[k]
                    else:
                        with z.open(k) as actual,old.open(k) as expected:
                            assert file_digest(actual,'sha256').digest()==file_digest(expected,'sha256').digest(),k
                assert sha256(z.read('Xinggui/程序/TK-assistant-latest.zip')).hexdigest()=='a18cfa55f05fb329120051a73341d6687e931ed273bb88b86c2d8b25d9027f02'
            text=''.join(digest(p)+'  '+p.name+'\n' for p in (full,patch))
            (full.parent/'SHA256SUMS.txt').write_text(text,encoding='utf8')
            print('1364 entries unchanged, 2 revised',full.stat().st_size,text)
