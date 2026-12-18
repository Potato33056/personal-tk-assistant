from pathlib import Path
from zipfile import ZipFile
from tempfile import TemporaryDirectory
from hashlib import sha256
import subprocess
root=Path(__file__).resolve().parent
package=root/'星轨-R32-双机定时-单独解压.zip'
assert sha256(package.read_bytes()).hexdigest()=='39f6622ccd9c4082fccdf17384789d5aa7f591d955363167f416fbc44d375c24'
with ZipFile(package) as z, TemporaryDirectory(dir=root,prefix='client-') as d:
    assert all(s.startswith('XG32/') and '..' not in s.split('/') and ':' not in s and '\\' not in s for s in z.namelist())
    z.extractall(d)
    kit=Path(d)/'XG32'
    subprocess.run([kit/'node/node.exe',root/'isolated.mjs',kit],cwd=kit,check=True,timeout=420)
