from source import *
release=here/'交付'
release.mkdir(exist_ok=True)
folder='星轨-'+version+'-扩展更新'
name='TK-assistant-latest.zip'
addon=(here/'addon.zip').read_bytes()
meta=json.loads((here/'source.json').read_text('utf8'))
assert digest(addon)==meta['sha256']
assert git('show','-s','--format=%T %P',meta['commit']).decode().split()==[meta['tree'],meta['ops'],meta['product']]
launcher=txt(r'''@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\extension-update.ps1" -Mode Update -Reset -ConfigPath "%LOCALAPPDATA%\PersonalTkAssistant\Test-0.2.118.34.json"
set "TK_UPDATE_EXIT=%ERRORLEVEL%"
pause
exit /b %TK_UPDATE_EXIT%''',False)
guide=txt('''星轨 R34 · 完整扩展 0.2.118.34
仅在独立配置使用。请保留比特 R5、广州联测服务和正式安装原样。

已有测试扩展
1. 先结束写入操作，记下原扩展 ID 和安装目录，备份原目录和浏览器配置。保留旧任务，不要卸载。
2. 将本包完整解压到新目录。保持 TK-assistant-latest.zip 原样，和更新助手、tools 目录放在一起。双击「更新助手.cmd」，输入原测试扩展目录，直接含 manifest.json 的那一层。助手会在旁边保留旧版备份，相同或更高版本不会重复覆盖。
3. 在原扩展卡片上点「重新加载」，确认 ID 没变、版本为 0.2.118.34。刷新工作页，核对外观、登录偏好和待核对记录。旧任务状态未明时先查回执。

全新独立配置
先把 TK-assistant-latest.zip 解压到一个固定的新目录。在 Chrome 或 Edge 的扩展管理页打开开发者模式，加载其中的 dist。不要在 R5 的浏览器配置里操作。

新版包含商品工作台、多鸿当前页整页匹配与订单备注提示、商品管理、运营中心和其他已有工具。订单保存、推单会改变业务记录。AI 初筛用自己的文字模型，选图文需要支持识图，调用可能计费。

更新扩展后保留原服务地址，不自动切换服务器。使用 R34 本机配套服务时在独立测试配置的「个人中心」登录，服务地址填 http://127.0.0.1:18456 。网页和插件分别核对登录状态。要看模拟店，可改用配套包内的模拟入口，勿使用真店。
如要回退，先关闭测试浏览器，另存当前目录，把助手生成的旧版备份复制回原路径。浏览器数据另行恢复。回退文件不能撤销已执行的业务操作。''')
files={name:addon,'更新助手.cmd':launcher,'tools/extension-update.ps1':git('show',meta['commit']+':tools/extension-update.ps1'),'使用说明.txt':guide}
files['SHA256SUMS.txt']=txt('\n'.join(digest(v)+'  '+k for k,v in files.items()),False)
target=release/(folder+'-完整包.zip')
with ZipFile(target,'x') as z:
    for key,data in files.items():write(z,folder+'/'+key,data,0 if key==name else 6)
(release/name).write_bytes(addon)
with ZipFile(target) as z:
    extract(z,here/'extension-check')
    assert all(z.read(folder+'/'+k)==v for k,v in files.items())
print(target.name,target.stat().st_size,digest(target.read_bytes()),flush=True)
verify=(oldfiles/'verify-extension.py').read_text('utf8')
verify=verify.replace('from runtime import','from source import').replace("old=repo/'reports/ops-1218-r32/joint1/check/Xinggui/程序/TK-assistant-latest.zip'","old=repo/'reports/ops-1218-r33/extension/TK-assistant-latest.zip'")
verify=verify.replace('0.2.118.33',version).replace('0.2.118.32','0.2.118.33')
verify=verify.replace('3899336e8e8f7f74c2cedcc329a25ba7553bd0e3a6fdd3bdb6d5f5ad78ac964e',meta['sha256']).replace('4a5d1abd2e5de91d87621779cbe4e5d9654b757d52379874d69ddbed48fbf22d',digest(prior.read_bytes()))
verify=verify.replace('R32 backup and R33 install','R33 backup and R34 install').replace('respective 310-file ZIPs','respective ZIPs')
(here/'verify-extension.py').write_text(verify,'utf8')
test=(oldfiles/'upgrade-joint.mjs').read_text('utf8')
for old,new in [('0.2.118.33',version),('n<=32','n<=33'),('version===33','version===34'),('launch(33)','launch(34)'),('previous,33','previous,34'),('v===33','v===34'),('verified-r33','verified-r34'),('-> R33','-> R34')]:
    assert old in test
    test=test.replace(old,new)
(here/'upgrade-joint.mjs').write_text(test,'utf8')
