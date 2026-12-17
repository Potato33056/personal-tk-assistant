from pathlib import Path, PurePosixPath
from zipfile import ZipFile, ZIP_DEFLATED, ZIP_STORED
import hashlib, json, re
from datetime import datetime
r=Path(__file__).resolve().parent
out=r/'out'
kit=r/'星轨-0.2.118.16-运营中心测试-更新整包.zip'
def digest(f):
    return hashlib.sha256(f.read_bytes()).hexdigest()
def ensure(zip):
    assert zip.testzip() is None
    names=set()
    for z in zip.infolist():
        name=z.filename
        assert not name.startswith('/') and ':' not in name and '\\' not in name and '..' not in name.split('/') and (z.external_attr >> 28) != 10
        assert name.casefold() not in names
        assert not re.search(r'(?i)(?:^|/)(?:\.env|\.git|\.npmrc|\.config|profiles?|backups?|logs?|credentials?)(?:/|$)|\.(?:pem|key|pfx|log|sqlite|dump|db|bak|crt|tgz)$',name),name
        names.add(name.casefold())
        if name.endswith(('.js','.mjs','.json','.ps1','.cmd','.txt','.html','.css')):
            assert b'192.0.2.41' not in zip.read(z),name
    return len(names)
def manual(zpath,target):
    with ZipFile(zpath) as z:
        ensure(z)
        assert all(n.startswith('dist/') for n in z.namelist())
        z.extractall(target)
def crlf(f,s):
    f.write_bytes((s.strip()+'\n').replace('\n','\r\n').encode('utf-8-sig'))
revision=(r/'revision.txt').read_text('ascii').strip()
assert re.fullmatch('[0-9a-f]{40}',revision)
crlf(out/'先读我.txt',f'''星轨 R16  |  Windows x64  |  0.2.118.16 测试整包  |  {datetime.now():%Y-%m-%d}
基于本地提交 {revision[:7]}。请先将整包完整解压到新目录，例如 D:\\XG16。不要在压缩包里直接运行。

先打开「星轨-206项进度对照.html」，无需登录或联网。默认看 R8 之后新增完成的 40 项。
在右上角选「12 月 16 日 09:34 至 R8」可查看 52 项进度更新。点开任意一行能看前后记录。
需按原编号筛选时，也可以用「星轨-206项核对表.xlsx」。完成 142 项，剩余 64 项，按表内验收范围计算。
Excel 里保留了极光官网参考链接，点击后会打开外部网站。仅在本机核对进度时无需点开。

从 R15 更新后，先双击「启动本机运营中心.cmd」。不登录即可在演示店试用以下改动。
1. 店铺管理按最近同步排列。鼠标移到时间上可看商品和指标各自的北京时间。越南店有 57 个链接，但商品未同步。
2. 保证金和在途资金按币种折算。悬停估算金额查看参与计算的币种。补缴、余额不足等筛选保留区别。
3. 健康与评价按完整的 30 天评价窗口计算普通差评率。七家在用店合计 40 / 1183，显示 3.4%。商责率另列。
4. 新插件与配套服务按每批最多 200 条同步违规和差评，末批核对通过才更新。此项需要配对模拟店，访客演示只读。

插件保留扣分违规和差评管理的超时提示。若已忽略的店铺恢复时超时，不要重复点「移除忽略」。
先取消选择，切回「未忽略」，再点「刷新列表」核对。没有收到确定答复前，相关店铺不会重复提交。
商品管理中打开「待接入工具 → 侵权检测」，可以核对本轮符合条件的商品数量。
已有检测结果的回读用隔离样本验过，普通插件未接真实检测、计费或原站账号，不会发起检测。
仅试用本机网页时可以不安装插件。浏览器未连接模拟商家页时，无法在插件中试用商家读取。

试用选品时打开「启动本机店铺操作模拟.cmd」。用窗口里的 r16-shops 和临时密码登录。
进入「选品与货源 → TK截流选品」或在同一浏览器里打开 http://127.0.0.1:18441/tk/selection 。
保留泰国站，点「查询」查看 32 件模拟商品。可切每页 10 或 20 条，点击商品标题可看本机预览。
勾选「潜力白牌」后有 16 件，按近期涨量降序。再勾选「国内有货」后有 4 件。
点击第一行「国内有货 · 10 家」，逐家核对拿货、成本和利润。星标后可用「我的收藏」筛选。
样本查询及货源链接都在本机，未接入真实榜单、1688、实时汇率、自动采集或选品导出。
目前只有泰国站有三级类目。不要用演示结果决定进货。如点「前往极光截流选品」会离开本机。

要试广告和发布，先关闭店铺模拟窗口，再打开「启动本机广告和发布模拟.cmd」，用 r16-ads 和本次密码登录。
到「广告与视频 → 发布到 TikTok → 发视频」选一个可用账号，点「从生成记录选」或「从资产库选」。
选好后可改标题、截帧、查看 AI 标记。模拟平台生成视频固定标记，自己上传可选。
广告户和发布账号分别连接、分别断开。账号断开后原标签、备注和国家清空。只操作内置样例。
本包未连接平台，无法读取你在极光保存的资产或真实投放。不会把文件发送到外网。

一、先看新版网页（无需安装插件）
双击「启动本机运营中心.cmd」，保留命令窗口。浏览器打开 http://127.0.0.1:18441/tk 。
未自动打开时，在独立测试浏览器中粘贴上面的地址。不要在同一个浏览器配置同时登录不同版本。
首页是数据大盘。「店铺」里有保证金管理、在途资金和健康与评价。「风控」里有违规记录和商品。
对照样例时选「健康与评价 → 有严重违规」，可见三家店、未回复差评 13 条。回到全部店铺后勾选未回复筛选，可见六家店。
「保证金管理」默认显示七家店，改为全部状态后八家。封店余额合计 90 美元，逐店冻结合计 120 美元，点金额可核对。
从大盘点「2 家店保证金要补缴」，可见马来西亚店待补缴 40 美元、泰国店待补缴 90 美元。
在「违规记录」按处罚筛选，查看工单原文、处罚标签和申诉时间。部分工单可能有多项处罚。
「在途资金」币种表可向下滚动，两个自然月的回款合计随日期变化。个人账号缺少来源的金额和比率保留空值。
看登录后菜单时，点右上角「登录」，使用窗口显示的临时账号和密码。关闭窗口后临时账号和服务端数据清空，重开会生成新密码。
只在本机运行。演示金额、店铺、汇率及记录为模拟数据。选品、广告授权、在线检测等仍有待接入部分。
这是本机预览，没有部署到云端。先前的网页地址和比特 R5 环境不会因解压、预览而更新。

二、选品、店铺备注及查看评价（无需插件）
关闭上一个窗口，双击「启动本机店铺操作模拟.cmd」。点右上角登录，用窗口里的 r16-shops 和临时密码。
登录后有 7 家在用、1 家搁置的模拟店。到「店铺管理」找美国站「北美家居店」，修改备注并刷新，核对其他店不受影响。
到「健康与评价」查看美国站，点开 101 条差评，可切到未回复 51 条。试试第二页或将每页改为 50 条、100 条。
到「保证金管理」查看模拟流水或标记已提取，重新打开可以撤销。在途资金显示原币。只用测试数据，不接入插件或真店。
这是单独的练习环境，有额外的评价测试记录。访客页面和只读助手使用标准演示数据，修改的备注不传过去。
切换到其他模式前关闭当前命令窗口。本机演示每次启动都会创建新库，关闭后操作不保留。

三、试用广告和发布（无需插件）
R16 一次只开一种模式。先关闭本机运营中心窗口，再双击「启动本机广告和发布模拟.cmd」。
在 http://127.0.0.1:18441/tk/ads 点「登录」，只使用窗口本次显示的 r16-ads 和临时密码。
「TikTok 广告」有 4 个模拟广告户。切到北美东岸查看明细，或勾选单个计划，放进规则组。多币种金额分开看。
可选择单个模拟广告户后点「断开」。重新连接时点「连接账户」，勾选需要恢复的广告户并确认。初始名单之外的 8201 没有计划。
可试单店和多店建计划、模拟授权、视频移除和恢复。已受理的视频变更约 20 分钟后重新读取才更新。
「商务中心」可查店铺、账号和广告户的模拟关系。仅预览，无对外授权。
「自动规则」选「新手模板」，修改保本 ROI，向下滚动勾选「模拟花园」整店，预览后点添加，再点「试运行本组」。
整店不含大促计划。预览不写日志，试跑只记预计动作和异常。在「规则记录」筛选结果，查看每条的条件和理由。
可按个人数值生成 4 条规则，或单独编辑。在本机只支持手动试运行，不会自动改广告或产生支出。
「发视频」底部列出模拟历史。可从有权限的已发布视频打开新建计划，选商品并预览挂车。
打开 http://127.0.0.1:18441/tk/ads/publish?tab=accounts 查看视频账号。
「账号」有 5 个模拟账号。可添加标签、备注和国家。两个名字相同的账号用 @ 账号区分。
账号页可试「连接新账号」或断开。断开后重连不会带回旧标签。若想核对下方初始数量，请重启模拟窗口。
「视频数据」显示 43 条记录。点播放次数等表头排序。全部读完后点「导出表格」下载含 42 张封面的 Excel。
「发视频」先选可用的测试账号，上传随包「模拟素材」中的本机色卡.webm。可改标题、加话题、选帧，或换用竖图.png。
「音乐」只有本机合成的测试音，音量供预览设置。不会生成混音文件。定时排期可在到点前取消，到了时间不会发布。
素材只送到本机核对大小，不保存文件。不要在此模式连接插件或使用真实素材。关闭窗口会清空模拟资料，已下载表格仍保留。
本版本未连接真实 TikTok 账号、商用曲库、广告投放和真实发布服务。

四、插件（按需，建议使用独立的测试浏览器配置）
全新试用时，将 TK-assistant-latest.zip 单独解压到新的固定目录。在 chrome://extensions 打开开发者模式，
选择「加载已解压的扩展程序」，选中内层含 manifest.json 的 dist 文件夹。核对版本为 0.2.118.16。
插件没有预设服务地址。需要联测时在星轨个人中心填 http://127.0.0.1:18441 （不加 /tk），按浏览器提示允许访问本机，用窗口里的临时账号登录。
联测只使用「启动本机运营中心.cmd」的 r16-demo 账号。其他两种模式不连接插件。
如果旧版测试插件仍处于登录状态，先核对待办，正常退出原测试账号后再切换地址。不在正式浏览器中操作。
仅限本机独立测试。不要使用真实账号或店铺，不要覆盖比特 R5、正式包或其他联测目录。

五、已有 R6 至 R15 独立测试副本时的可选升级
请先等旧任务结束并保留待核对记录。不要卸载旧扩展。把本整包放到旧目录外，双击「更新助手.cmd」。
只输入要更新的 R6 至 R15 测试插件目录（直接包含 manifest.json）。脚本将旧目录备份到同级，然后替换为 R16。
在扩展管理页点「重新加载」，再刷新测试页面。需要回退时，先关闭测试浏览器，另存当前插件目录，将备份目录恢复原名及位置。
备份仅含扩展文件。浏览器账号、设置和任务记录仍在原浏览器配置中。插件更新不会更换旧网站，也不会迁移数据库。

六、用自己的助手查模拟店（可选）
客户端使用 MCP 标准输入输出方式。命令填解压目录下 preview\\node\\node.exe 的完整路径。
第一个参数填 preview\\operations-service\\read-mcp.mjs 的完整路径，第二个参数填 --sample。
不用启动网站，不要提供账号、密码或密钥。只返回内置演示数据，不读取本机店铺操作记录。更多例子见「只读助手说明.md」。

随附 Node.js 22.24.0 及依赖，使用条款见 preview 内相应的许可证文件。此版不需要另外安装 Node.js 或数据库。''')
with ZipFile(kit,'x',ZIP_DEFLATED,compresslevel=5) as z:
    for f in sorted(out.rglob('*')):
        if f.is_file():
            assert not f.is_symlink()
            z.write(f,'Xinggui-R16/'+f.relative_to(out).as_posix(),compress_type=ZIP_STORED if f.suffix=='.zip' else ZIP_DEFLATED)
check=r/'check'
check.mkdir()
with ZipFile(kit) as z:
    print('entries',ensure(z),'max path',max(map(len,z.namelist())))
    z.extractall(check)
root=check/'Xinggui-R16'
manual(root/'TK-assistant-latest.zip',check/'manual')
for v,source in [(6,'ops-1215-r6')]+[(n,f'ops-1216-r{n}') for n in range(7,13)]+[(n,f'ops-1217-r{n}') for n in (13,14,15)]:
    dest=check/f'old-{v}'
    manual(r.parent/source/'out/TK-assistant-latest.zip',dest)
    assert json.loads((dest/'dist/manifest.json').read_text('utf8'))['version']==f'0.2.118.{v}'
for f in out.rglob('*'):
    if f.is_file(): assert digest(root/f.relative_to(out))==digest(f)
for f in (r/'build/dist').rglob('*'):
    if f.is_file(): assert digest(check/'manual'/f.relative_to(r/'build'))==digest(f)
print('size',kit.stat().st_size,'hash',digest(kit))
(r/'SHA256SUMS.txt').write_text(digest(kit)+'  '+kit.name+'\n'+digest(out/'TK-assistant-latest.zip')+'  TK-assistant-latest.zip\n','utf8')
