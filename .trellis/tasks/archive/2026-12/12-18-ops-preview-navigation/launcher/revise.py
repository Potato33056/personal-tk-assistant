"""Build the launcher from the unchanged R31 archive. No permission or credential changes."""
from pathlib import Path
from zipfile import ZipFile
from hashlib import file_digest
here=Path(__file__).resolve().parent
source=here.parent/'ops-1218-r31/joint1/星轨-0.2.118.31-运营中心与新版商品工作台-离线体验包.zip'
checksum='ec6fe9480f1f258f9de91fb558adf37055f88a30b74e269789fbde6ee3015205'
def modify(raw):
    def add(before,part):
        nonlocal raw
        assert raw.count(before)==1
        raw=raw.replace(before,part+'\n'+before)
    add('  await desk.bringToFront();',"""  // This boot always uses an empty, temporary browser profile. Give only
  // that profile the already signed-in mock website address for the shortcut.
  // No credential, permission or plugin session is transferred.
  assert.equal(kit.username,'xinggui-local');
  assert.equal(new URL(web.url()).origin,origin);
  const ready=await desk.evaluate(async ({origin,username})=>{
    const local=chrome.storage.local;
    const names=await local.getKeys();
    if(names.includes('operationsAccountSession')||names.includes('operationsLoginPreferences'))return false;
    await local.set({operationsLoginPreferences:{origin,username}});
    return true;
  },{origin,username:kit.username});
  assert.equal(ready,true);""")
    add("  console.log('要看两件商品的工厂和型号如何匹配，请打开启动脚本旁的「旧订单三步图解.html」。');",
        "  console.log('工作台左侧「TK运营中心」可直接打开同一模拟网页。网页和插件账号独立，未授予插件额外权限。');")
    add("    await desk.screenshot({path:join(base,'商品工作台.png'),animations:'disabled'});", """    const init=async()=>desk.evaluate(async()=>{
      const local=chrome.storage.local;
      return {login:(await local.get('operationsLoginPreferences')).operationsLoginPreferences,
        session:(await local.getKeys()).includes('operationsAccountSession'),
        grant:await chrome.permissions.contains({origins:['http://127.0.0.1/*']})};
    });
    const expected={login:{origin,username:kit.username},session:false,grant:false};
    assert.deepEqual(await init(),expected);
    const openTab=async (callback,path)=>{
      const event=ctx.waitForEvent('page');
      await callback();
      const p=await event;
      await p.waitForURL(origin+path);
      return p;
    };
    const visit=()=>desk.locator('[data-nav=operations]').first().click();
    const home=await openTab(visit,'/tk');
    await home.locator('.overview-tasks').waitFor();
    assert.match(await home.locator('#session').innerText(),/本机模拟/);
    await home.close();
    const products=await openTab(()=>desk.evaluate(async()=>{
      const workspace=await import(chrome.runtime.getURL('operations-workspace.js'));
      await workspace.openOperationsWebsite('products');
    }),'/tk/products');
    await products.locator('.catalog-table tbody tr').first().waitFor();
    assert.match(await products.locator('#session').innerText(),/本机模拟/);
    await products.close();
    assert.equal(await desk.locator('.dh-desk article').count(),7);
    const account=await ctx.newPage();
    await account.goto(new URL('app.html?view=account',desk.url()).href);
    await account.locator('[data-ops-login]').waitFor();
    for(const [field,value] of Object.entries({...expected.login,password:''})){
      assert.equal(await account.locator('[data-ops-login] [name="'+field+'"]').inputValue(),value);
    }
    assert.ok(await account.locator('[data-ops-action=website]').isVisible());
    await account.close();
    assert.deepEqual(await init(),expected);
    console.log('Verified desk link, website and product view, optional login, no device session or new host grant.');""")
    add('    assert.deepEqual(errors,[]);',"""    await web.locator('#session [data-action=logout]').click();
    await web.locator('#login').waitFor();
    const guest=await openTab(visit,'/tk');
    await guest.locator('#guest-login').waitFor();
    assert.equal(await guest.locator('#session').isVisible(),false);
    assert.deepEqual(await init(),expected);
    await guest.close();
    console.log('Verified public view after logout.');""")
    return raw

if __name__=='__main__':
    with source.open('rb') as f:
        assert file_digest(f,'sha256').hexdigest()==checksum
    with ZipFile(source) as z:
        script=modify(z.read('Xinggui/程序/quick.mjs').decode('utf8'))
        (here/'quick.mjs').write_text(script,'utf8',newline='\n')
        (here/'lab/Xinggui/程序/after.mjs').write_text(script.replace('18451','18452'),'utf8',newline='\n')
