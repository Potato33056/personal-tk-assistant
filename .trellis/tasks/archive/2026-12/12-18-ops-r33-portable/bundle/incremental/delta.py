"""Create one local patch for the supported R32 and R31 offline ZIPs."""
from pathlib import Path
from zipfile import ZipFile
from hashlib import sha256,file_digest
from struct import unpack
from contextlib import ExitStack
import re,json

here=Path(__file__).resolve().parent
base=here.parents[1]
sources=[base/'ops-1218-r32/joint1/星轨-0.2.118.32-运营中心与新版商品工作台-离线体验包.zip',
         base/'ops-1218-r31/joint1/星轨-0.2.118.31-运营中心与新版商品工作台-离线体验包.zip',
         base/'ops-1218-nav/交付/星轨-R31-离线体验包-含工作台直达.zip']
target=here.parent/'joint1/星轨-0.2.118.33-运营中心与新版商品工作台-离线体验包.zip'
pins=['96f90e2094fef0a09e2913d5ee071a3dabf16a5e51f4a3e6954701f3f7086d68',
      'ec6fe9480f1f258f9de91fb558adf37055f88a30b74e269789fbde6ee3015205',
      '0f511b25c05e540901d9344a1af5c5697aa536f48875d2e3a625b56fab406731',
      (target.parent/'SHA256SUMS.txt').read_text('utf8').split()[0]]
block=4*1024*1024
assert pins[-1]=='8cdc81489c3349c2497f0469f94098c47bab7222c5ce1ff177635ab7785af9c1'
def index(file,pin):
    with file.open('rb') as f,ZipFile(file) as z:
        assert file_digest(f,'sha256').hexdigest()==pin
        f.seek(0)
        hashes=[sha256(chunk).hexdigest() for chunk in iter(lambda:f.read(block),b'')]
        parts={}
        for entry in z.infolist():
            f.seek(entry.header_offset+26)
            a,b=unpack('<HH',f.read(4))
            parts[entry.filename]=(entry.header_offset+30+a+b,entry.compress_size)
        assert len(parts)==len(z.namelist())
        return parts,dict(bytes=file.stat().st_size,sha=pin,blocks=hashes)
def grab(f,section):
    off,n=section
    f.seek(off)
    data=f.read(n)
    assert len(data)==n
    return data

def matches(old,new):
    # Compressed add-on streams contain long identical stored blocks. Use a
    # short content marker to find them again after e.g. a changed image.
    if old==new:
        yield 0,0,len(new)
        return
    if len(new)<192*1024:return
    def marks(data):
        for m in re.finditer(rb'\xed[\x00-\xbf]',data):
            yield m.start()
    known={old[i:i+32]:i for i in marks(old) if i+32<=len(old)}
    used=0
    for i in marks(new):
        if i<used or i+32>len(new):continue
        j=known.get(new[i:i+32])
        if j is None:continue
        back=min(i-used,j)
        extent=min(len(new)-i,len(old)-j)
        a=b=0
        while back:
            n=1<<(back.bit_length()-1)
            if new[i-a-n:i-a]==old[j-a-n:j-a]:a+=n
            back=min(n-1,min(i-used,j)-a)
        while extent-b>=32768 and new[i+b:i+b+32768]==old[j+b:j+b+32768]:b+=32768
        fwd=min(32767,extent-b)
        while fwd:
            n=1<<(fwd.bit_length()-1)
            if new[i+b:i+b+n]==old[j+b:j+b+n]:b+=n
            fwd=min(n-1,extent-b)
        if a+b<96:continue
        assert new[i-a:i+b]==old[j-a:j+b] and i-a>=used
        yield i-a,j-a,a+b
        used=i+b

def common_ranges(handles,parts,current):
    # Each release can have its own offsets inside the compressed add-on.
    # Only reuse ranges provably present in every supported input.
    shared=[(0,[],len(current))]
    for f,part in zip(handles,parts,strict=True):
        if not shared:break
        common=[]
        k=0
        for i,j,n in matches(grab(f,part),current):
            while k<len(shared) and shared[k][0]+shared[k][2]<=i:k+=1
            while k<len(shared) and shared[k][0]<i+n:
                start,offsets,length=shared[k]
                low,high=max(start,i),min(start+length,i+n)
                if high>low:
                    common.append((low,[p+low-start for p in offsets]+[part[0]+j+low-i],high-low))
                if start+length>i+n:break
                k+=1
        shared=common
    return shared

def create():
    *prior,(out,p3)=[index(f,h) for f,h in zip([*sources,target],pins,strict=True)]
    assert len({p['bytes'] for _,p in prior})==len(prior)
    data=bytearray()
    pieces=[]
    with ExitStack() as stack,target.open('rb') as dest:
        handles=[stack.enter_context(path.open('rb')) for path in sources]
        cursor=0
        def literal(end):
            nonlocal cursor
            if cursor==end:return
            assert cursor<end
            chunk=grab(dest,(cursor,end-cursor))
            pieces.append([len(chunk)])
            data.extend(chunk)
            cursor=end
        for name,(pos,size) in out.items():
            if not all(name in idx for idx,_ in prior):continue
            current=grab(dest,(pos,size))
            parts=[idx[name] for idx,_ in prior]
            for i,offsets,n in common_ranges(handles,parts,current):
                literal(pos+i)
                assert n>0 and len(offsets)==len(handles)
                pieces.append([n,*offsets])
                cursor+=n
        literal(p3['bytes'])
        assert sum(x[0] for x in pieces)==p3['bytes']
        for i,f in enumerate(handles,1):
            k=0
            digest=sha256()
            for x in pieces:
                n=x[0]
                if len(x)==1:
                    digest.update(data[k:k+n])
                    k+=n
                else:digest.update(grab(f,(x[i],n)))
            assert k==len(data) and digest.hexdigest()==p3['sha']
    print('changed bytes',len(data),'pieces',len(pieces),'of',cursor,flush=True)
    manifest=dict(block=block,sources=[dict(p,version=version) for (_,p),version in zip(prior,['R32','R31','R31 直达版'],strict=True)],output=p3,filename=target.name,pieces=pieces)
    assert len(data)<12*1024*1024
    (here/'content.bin').write_bytes(data)
    (here/'plan.json').write_text(json.dumps(manifest,ensure_ascii=False,separators=(',',':')),'utf8')
if __name__=='__main__':create()
