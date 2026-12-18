"""Exercise a clean R31 profile at 18452, never touch a user's R31 installation."""
from pathlib import Path
from zipfile import ZipFile
from hashlib import file_digest
here=Path(__file__).resolve().parent
source=here.parent/'ops-1218-r31/joint1/星轨-0.2.118.31-运营中心与新版商品工作台-离线体验包.zip'
with source.open('rb') as f:
    assert file_digest(f,'sha256').hexdigest()=='ec6fe9480f1f258f9de91fb558adf37055f88a30b74e269789fbde6ee3015205'
target=here/'lab'
target.mkdir(exist_ok=False)
program=target/'Xinggui/程序'
with ZipFile(source) as z:
    for name in z.namelist():
        assert name.startswith('Xinggui/') and (target/name).resolve().is_relative_to(target)
        if name.startswith(('Xinggui/星轨插件/','Xinggui/程序/preview/','Xinggui/程序/chrome-win64/','Xinggui/程序/node_modules/')) or name in ('Xinggui/启动星轨.cmd','Xinggui/程序/quick.mjs'):
            z.extract(name,target)
for path in ['preview/operations-service/preview-integrated.mjs','preview/operations-service/preview-catalog.mjs','quick.mjs']:
    file=program/path
    b=file.read_bytes()
    assert b.count(b'18451') in (1,2)
    file.write_bytes(b.replace(b'18451',b'18452'))
file=program/'quick.mjs'
source=file.read_text('utf8')
assert source.count('  await desk.bringToFront();')==1
observe="""  const [target]=await Promise.all([ctx.waitForEvent('page'),desk.locator('[data-nav=operations]').first().click()]);
  await target.waitForLoadState('domcontentloaded');
  await target.locator('[data-ops-login]').first().waitFor();
  const destination=new URL(target.url());
  assert.equal(destination.protocol,'chrome-extension:');
  assert.equal(destination.search,'?view=account');
  assert.equal(await target.locator('[name=origin]').inputValue(),'');
  assert.equal(await web.locator('#session').isVisible(),true);
  assert.equal(await desk.evaluate(()=>chrome.permissions.contains({origins:['http://127.0.0.1/*']})),false);
  console.log('R31 self-hosted button still asks for origin',destination.pathname+destination.search);
  await target.screenshot({path:join(base,'入口实测.png'),animations:'disabled'});
  await target.close();
"""
(program/'before.mjs').write_text(source.replace('  await desk.bringToFront();',observe+'  await desk.bringToFront();'),'utf8')
