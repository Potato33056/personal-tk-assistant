from source import *
release=here/'交付'
extension=release/('星轨-'+version+'-扩展更新-完整包.zip')
service=release/'星轨-R34-运营中心配套服务-Windows-x64.zip'
combined=release/('星轨-'+version+'-完整扩展与运营中心配套服务.zip')
folder='XG34/'
guide=txt(r'''星轨 R34  |  0.2.118.34  |  2026-12-19
完整扩展更新 + 运营中心服务 · Windows x64

把压缩包完整解压到新目录，例如 D:\XG34。打开本说明所在的 XG34 文件夹。不要用比特 R5 的目录或浏览器配置。解压不会自动更新现有环境。

只更新独立测试扩展
在「扩展更新」内运行「更新助手.cmd」，选择旧扩展的安装目录，按说明点原扩展卡片的「重新加载」。保留内层 TK-assistant-latest.zip 原样。助手备份扩展目录，浏览器配置请单独备份。不要先卸载。
全新浏览器配置请解压内层 ZIP，在扩展管理页选择「加载已解压的扩展程序」，指向 dist 文件夹。

需要配套网页和插件联用
在 XG34-Service 里双击「启动本机运营中心.cmd」。首次为 xinggui 设置本机密码，保持窗口开启。
网页   http://127.0.0.1:18456/tk
插件   在「个人中心」填 http://127.0.0.1:18456 和同一账号密码。网页和插件分别确认登录状态。升级插件本身不会改原连接地址。
本机库首次为空，不含任何人的店铺、密码、配置或 AI 密钥。自用 AI 检测见「商品管理 → 侵权检测与更多工具 → 侵权检测」。模型需在插件配置中设置，点击开始才调用，服务商可能计费。

想先看有数据的模拟店
改用 XG34-Service 里的「查看模拟店.cmd」。独立配置中打开 http://127.0.0.1:18457/tk ，账号及本次密码见启动窗口。这套示例不绑定或同步商家数据。请勿在真店操作。
两种服务请分开体验。在对应窗口按回车保存退出。普通服务数据在 data，模拟数据在「本机模拟数据」。请保管好解压后产生的数据。请勿将运行过的目录转发给别人。

本次整合
· 运营中心 d8dc4f2，工作台 3b73108，本地整合 bd36930。相对 R33 更新 18 个扩展文件，新增 3 个，没有删减。
· 新增自用 AI 标题或图文初筛、结果缓存和在售归集，补齐筛选导出和选品利润。工作台保留多鸿整页匹配、订单备注提示和旧单目录匹配。
· 广告投放和视频发布仅模拟，长测仍单列。更新包不含正式部署、浏览器安装或云端数据。详细步骤和回退方法见各自的使用说明。''')
with ZipFile(extension) as ext,ZipFile(service) as srv:
    scan(ext);scan(srv)
    items={'先看这里.txt':guide}
    for k in ext.namelist():items['扩展更新/'+k.split('/',1)[1]]=ext.read(k)
    for k in srv.namelist():items[k]=srv.read(k)
assert items['扩展更新/TK-assistant-latest.zip']==(release/'TK-assistant-latest.zip').read_bytes()
assert b'--no-open\r\n' in items['XG34-Service/查看模拟店.cmd']
assert not any('/data/' in k and 'node_modules' not in k for k in items)
assert not any('192.0.2.41' in v.decode('utf8','ignore') for k,v in items.items() if k.endswith(('.txt','.js','.mjs','.cmd','.ps1','.json')) and 'node_modules' not in k)
with ZipFile(combined,'x') as z:
    for k,v in items.items():write(z,folder+k,v,0 if k.endswith('.zip') else 5)
with ZipFile(combined) as z:
    extract(z,here/'complete-final')
    for k,v in items.items():assert (here/'complete-final'/folder/k).read_bytes()==v,k
    print('Verified combined files',len(items),flush=True)
sums=[]
for f in (combined,extension,service,release/'TK-assistant-latest.zip'):
    sums.append(digest(f.read_bytes())+'  '+f.name)
    print(f.stat().st_size,sums[-1],flush=True)
(release/'SHA256SUMS.txt').write_bytes(txt('\n'.join(sums),False))
(release/'使用说明.txt').write_bytes(guide)
