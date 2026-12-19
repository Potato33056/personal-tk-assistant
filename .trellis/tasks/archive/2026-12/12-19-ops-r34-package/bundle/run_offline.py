from source import *
area=Path(tempfile.mkdtemp(prefix='verify-xg-r34-',dir=repo.parent)).resolve()
assert area.parent==repo.parent
(here/'test-area.txt').write_text(str(area),'utf8')
with ZipFile(here/'snapshot.zip') as archive:
    for key in archive.namelist():safe(key.rstrip('/'))
    archive.extractall(area)
for name in ['operations-service/node_modules','node_modules/playwright-core']:
    shutil.copytree(repo/name,area/name)
print('Isolated test tree',area.name,flush=True)
with (here/'offline.log').open('wb') as f:
    result=run(['node','--test','--test-concurrency=4','--test-reporter=spec','tests/*.test.mjs','operations-service/acceptance-own-check.mjs'],cwd=area,stdout=f,stderr=f)
sys.exit(result.returncode)
