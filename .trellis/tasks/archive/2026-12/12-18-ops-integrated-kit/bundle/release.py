from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import hashlib, re, sys, io

here=Path(__file__).resolve().parent
repo=here.parents[1]
source=repo/'reports/ops-1218-r29/星轨-0.2.118.29-运营中心测试-更新整包.zip'
def digest(x): return hashlib.sha256(x).hexdigest()
def text(s,bom=True):
    return (s.strip().replace('\r\n','\n').replace('\n','\r\n')+'\r\n').encode('utf-8-sig' if bom else 'utf-8')
assert digest(source.read_bytes())=='fddad6c5ce00a5dc4e0d6b517ffdc2d941b37b84c1eb661fa701ae450dc6116d'
inner='c4cbe142936b7f56e406c48e9a12f3e5927009a20937f54a7c53917c905bd4b2'
files={}
with ZipFile(source) as z:
    assert z.testzip() is None and len(z.namelist())==622
    for name in z.namelist():
        assert name.startswith('Xinggui-R29/')
        key=name.split('/',1)[1]
        assert not key.startswith('/') and '..' not in key.split('/') and '\\' not in key and ':' not in key
        files[key]=z.read(name)
assert digest(files['TK-assistant-latest.zip'])==inner
with ZipFile(io.BytesIO(files['TK-assistant-latest.zip'])) as z:
    assert len(z.namelist())==297 and z.testzip() is None
# The single package uses the two committed source trees. Keep old installers
# and the three temporary modes, and give the merged plugin its own version.
addon=(here/'combined-plugin.zip').read_bytes()
inner=digest(addon)
assert inner=='80524934a25e82c84474b1c166ad76e1d01bec3543b208ccf5ee62bd18984915'
manual_files={}
with ZipFile(io.BytesIO(addon)) as z:
    assert z.testzip() is None and len(z.namelist())==310
    for key in z.namelist():
        assert key.startswith('dist/') and '..' not in key.split('/') and '\\' not in key
        assert z.read(key)==(here/'combined'/key).read_bytes()
        manual_files['Xinggui/星轨插件/'+key[5:]]=z.read(key)
files['TK-assistant-latest.zip']=addon
update=files['更新助手.cmd']
assert update.count(b'0.2.118.29')==1
files['更新助手.cmd']=update.replace(b'0.2.118.29',b'0.2.118.30')
parts=['server.mjs','web-products.js','preview-catalog.mjs','preview-integrated.mjs']
for fn in parts:
    files['preview/operations-service/'+fn]=(repo/'operations-service'/fn).read_bytes()
    assert files['preview/operations-service/'+fn]==(here/'combined/operations-service'/fn).read_bytes()
    # Match the extra terminal line in these two original ZIP entries.
    if fn.startswith('preview-'):
        k='preview/operations-service/'+fn
        files[k]=files[k].rstrip(b'\n')+b'\n\n'
entry=r'''@echo off
setlocal
chcp 65001 >nul
set "NODE_OPTIONS="
set "NODE_PATH="
set "NODE_COMPILE_CACHE="
pushd "%~dp0程序\preview"
if errorlevel 1 goto failed
if /i "%~1"=="--no-open" goto verify
"node\node.exe" "operations-service\preview-integrated.mjs"
goto done
:verify
"node\node.exe" "operations-service\preview-integrated.mjs" --no-open
:done
set "XG_EXIT=%ERRORLEVEL%"
popd
if "%XG_EXIT%"=="0" exit /b 0
:failed
if /i "%~1"=="--no-open" exit /b 1
pause
exit /b 1'''
manual=r'''星轨　运营中心与商品工作台　0.2.118.30 整合测试包　Windows x64

开始使用

1. 整个压缩包解压到新目录，例如 D:\星轨测试。请勿覆盖之前的扩展或旧库。请保留比特 R5 配置和正在联测的窗口。
2. 运营中心直接双击「启动星轨.cmd」。无需安装 Node。等首次创建模拟店完成，浏览器将打开 http://127.0.0.1:18450/tk 。若端口已占用，请先结束上一次本机演示。
3. 点击网页右上「登录」。本机账号 xinggui-local 已填好，只填启动窗口里的本次密码。请勿使用真实密码。登录后可在同一窗口连续使用店铺、资金、违规、选品、广告和发布。
4. 用完后回到启动窗口按回车，等服务退出。再次从同一目录启动，用新显示的密码登录。若只关了网页，直接打开上面的网址即可。

打开商品工作台

1. 插件包括多鸿 V6 原始 SKU 匹配、生产资料保存、整单推送、妙手工作台和运营中心。上一版 R29 不含这次多鸿改动。本次插件为 0.2.118.30。
2. 初次试用请在全新的 Chrome 测试配置打开 chrome://extensions/，开启开发者模式，点「加载已解压的扩展程序」，选择「星轨插件」文件夹。不要选整个 Xinggui 目录，也不用解压第二遍。
3. 进入「商品工作台 → 订单匹配与推单」。先在演练模式查看。不要连接真实订单，两个自动开关保留关闭。多鸿真实连接下的保存和推送会改变实际订单。真实回执、图库关联和推送弹窗仍待实测。演练记录只在当前标签页会话内保留。
4. 原有测试配置如需保留待核对任务，请先备份，按「程序\更新与回退.txt」原路径更新。新安装的扩展 ID 可能变化，不能代替旧扩展核对历史任务。不要在两个扩展里重复提交。

运营中心可以直接试的操作

· 改一家店的备注，再到保证金和在途资金查明细、标记流水。保证金、在途资金和违规可按已应用筛选与排序下载所有匹配页，文件标为星轨样表，原站文件格式待核。
· 在健康与评价中查看北美家居店的 101 条差评，打开违规工单及关联商品。登录后可使用模拟商品、侵权词与判罚库。
· 在选品中查看国内同款、试改价格和收藏。在广告与视频中可进入商务中心、试算规则、查看视频和模拟排期。只用「程序\模拟素材」中的文件。
· 运营中心本机服务只使用模拟店，不连接真实投放、发布、检测或计费服务。需要检查插件列表时，在新测试插件个人中心中填写 http://127.0.0.1:18450 和启动窗口的账号密码。整合入口拒绝接收新的商家绑定和同步。

保存范围

· 运行后新增「程序\preview\本机模拟数据」。店铺备注、搁置、个人词、星标及模拟排期等保存在本机。广告规则试算、手动预算变化、未提交的表单及本次临时会话不会跨重启保存。不要分享运行过的目录。
· 备份时请先按回车关闭服务，再完整保留解压后的文件夹。需要重新体验初始数据时将原包另解压到新目录。不要向此目录迁移其他版本的库。
· 「程序」中保留原 R29 三个临时入口，可单独运行，一次只开一个。原进度清单按构建时点留档。最新进度以仓库的运营中心总表为准。
· 此包没有更新比特、广州服务或正式安装。未接入的外部接口和实际提交结果仍按原任务记录核对。'''
original=files.pop('操作与回退说明.txt').decode('utf-8-sig')
files['更新与回退.txt']=text('''星轨 0.2.118.30　测试插件更新与回退

只用于单独的测试配置。先关闭该测试配置中的星轨窗口，记录原插件目录和版本，保留旧目录副本及历史任务。
初次安装可直接按上一级「使用说明」加载「星轨插件」目录，无需运行更新助手。
已使用更新助手进行测试的，可运行同目录的「更新助手.cmd」，手工核对目标为原测试扩展目录。选择存放 manifest.json 的那一层。更新后从扩展管理页面刷新并确认版本 0.2.118.30。不要选择比特 R5、正式版或本次包内的星轨插件目录作为原安装目录。
更新助手使用同目录的 TK-assistant-latest.zip。包内文件与上一级可加载目录相同。保持原位置和扩展 ID 后，核对旧任务、外观和待确认记录。回退只恢复已保存的扩展文件，不会撤销已发出的业务操作。
以下为 R29 功能和操作记录。三个临时入口及其各自的密码仅供复验旧流程，日常体验请从上一级「启动星轨」进入。旧版散列和目录名仅适用于原始 R29 包。
'''+'\n'+original)
files['构建时记录/原R29使用说明.txt']=files.pop('先读我.txt')
for k in list(files):
    if k.startswith('星轨-'):files['构建时记录/'+k]=files.pop(k)
archive={'Xinggui/启动星轨.cmd':text(entry,False),'Xinggui/使用说明.txt':text(manual)}
archive.update(manual_files)
archive.update({'Xinggui/程序/'+name:payload for name,payload in files.items()})
assert len(archive)==936 and len(set(x.casefold() for x in archive))==936
for path,data in archive.items():
    assert '本机模拟数据' not in path and '联测码' not in path and 'private-' not in path
    assert not re.search(r'(\.key|\.pem|\.pfx|\.sqlite|\.db|\.bak|\.log|\.dump)$',path)
    if path.endswith(('.js','.mjs','.json','.ps1','.cmd','.txt','.html','.css')):
        assert b'PRIVATE KEY-----' not in data,path
        # pg-types ships static inet parsing cases in the hash-pinned runtime.
        if b'192.168.' in data:
            assert path=='Xinggui/程序/preview/operations-service/node_modules/pg-types/test/types.js'
            assert data.count(b'192.168.')==4
        for addr in re.findall(rb'https?://((?:\d{1,3}\.){3}\d{1,3})',data):
            assert addr.startswith(b'127.'),path
label=sys.argv[1]
assert re.fullmatch('[a-z0-9-]{1,24}',label)
out=here/label
out.mkdir(exist_ok=False)
kit=out/'星轨-0.2.118.30-运营中心与商品工作台-整合测试包.zip'
# Preserve the file times recorded by the original Windows build, even when
# repeating the exact R30 build later. This script only produces that release.
seconds={0:24,185:26,225:30,245:32,314:38,627:40,921:48}
with ZipFile(kit,'x',ZIP_DEFLATED,compresslevel=5) as z:
    for index,(name,payload) in enumerate(archive.items()):
        if index in seconds: stamp=(2026,12,18,11,31,seconds[index])
        info=ZipInfo(name,stamp)
        info.create_system=0
        z.writestr(info,payload,compress_type=ZIP_DEFLATED,compresslevel=5)
with ZipFile(kit) as z:
    assert z.testzip() is None
    assert set(archive)==set(z.namelist())
    for k in archive: assert archive[k]==z.read(k)
    z.extractall(out/'check')
for k in archive: assert archive[k]==(out/'check'/k).read_bytes()
hashkit=digest(kit.read_bytes())
assert hashkit=='48088d8ba117d305f7417ff05b6c14e1418beffb04bcd93fc82bd3c2baf4a7f1',hashkit
(out/'SHA256SUMS.txt').write_text(hashkit+'  '+kit.name+'\n'+inner+'  Xinggui/程序/TK-assistant-latest.zip\n','utf8')
print(hashkit,kit.stat().st_size,'bytes',len(archive),'files; extension 310 files checked')
