from source import *
release=here/'交付'
release.mkdir(exist_ok=True)
meta=json.loads((here/'source.json').read_text('utf8'))
runtime=repo/'reports/ops-1218-r33/runtime.zip'
assert digest(runtime.read_bytes())=='3c8c21401c3e67bc0c7e2cf0d7664b64a6d347047ea46860dcee053306861de8'
prefix='Xinggui/程序/preview/'
parts={}
with ZipFile(runtime) as old:
    for n in old.namelist():
        if not n.startswith(prefix):continue
        key=n[len(prefix):]
        if key.startswith(('operations-service/node_modules/','node/')):
            parts[key]=old.read(n)
        if key.startswith('src/'):parts[key]=(out/key).read_bytes()
    assert old.read(prefix+'operations-service/package.json')==(out/'operations-service/package.json').read_bytes()
assert {'node/node.exe','node/LICENSE.txt','operations-service/node_modules/pg/package.json','operations-service/node_modules/@electric-sql/pglite/package.json'}<=set(parts)
for k in ['pg','@electric-sql/pglite']:
    key='operations-service/node_modules/'+k+'/package.json'
    d=json.loads(parts[key])
    assert d['version']==json.loads((out/key).read_text('utf8'))['version']
    print(k,d['version'])
with ZipFile(here/'snapshot.zip') as code:
    assert code.comment.decode()==meta['commit']
    for name in sorted(code.namelist()):
        if not name.startswith('operations-service/') or name.endswith('/'):continue
        sub=name.split('/',1)[1]
        if sub.startswith('acceptance') or '/' in sub:continue
        data=code.read(name)
        if sub in ['preview-integrated.mjs','preview-catalog.mjs']:
            assert data.count(b'18450') in [1,2]
            data=data.replace(b'18450',b'18457')
        parts[name]=data
    for name in ['operations-service/windows/New-OperationsTls.ps1','operations-service/windows/Start-Operations.ps1']:
        parts[name]=code.read(name)
    for name in ['notes/operations-owner-data.md','notes/operations-ai-check.md']:
        parts[name]=code.read(name)
    for name in list(parts):
        if name.startswith('src/'):assert parts[name]==code.read(name)
    for name,data in list(parts.items()):
        if not name.startswith('operations-service/') or '/node_modules/' in name or not name.endswith(('.js','.mjs','.css','.html')):continue
        for match in re.findall(r"\.\./src/([A-Za-z0-9._-]+\.(?:js|mjs|css|json))",data.decode('utf8')):
            key='src/'+match
            parts[key]=code.read(key)
    # The owner-data reader now imports penalty helpers with additional relative dependencies.
    pending=[k for k in parts if k.startswith('src/')]
    while pending:
        item=pending.pop()
        for path in re.findall(r"""(?:\bfrom\s*|\bimport\s*\(?\s*|new URL\(\s*)['"]\./([\w./-]+\.(?:js|mjs|css|json))['"]""",parts[item].decode('utf8')):
            key='src/'+path
            if key not in parts:
                parts[key]=code.read(key)
                pending.append(key)
    for name in ['operations-service/server.mjs','operations-service/product-sync.mjs','operations-service/owner-data.mjs','operations-service/web-selection-embed.js','operations-service/product-risk.mjs','operations-service/web-products.js','operations-service/owner-data.example.json','operations-service/package-lock.json','src/shop-health-adapter.js','src/product-actions.js']:
        assert parts[name]==code.read(name)
parts['package.json']=b'{"private":true,"name":"xinggui-operations-r34","version":"0.2.118","type":"module"}\n'
parts['operations-service/local.mjs']=(here/'local.mjs').read_bytes()
defaults=json.loads(parts['operations-service/owner-data.example.json'])
defaults['username']='xinggui'
parts['owner-data.example.json']=(json.dumps(defaults,ensure_ascii=False,indent=2)+'\n').encode('utf8')
def launch(entry,options=''):
    return txt(r'''@echo off
setlocal
chcp 65001 >nul
pushd "%~dp0" || exit /b 1
set "NODE_OPTIONS="
set "NODE_PATH="
"%~dp0node\node.exe" "%~dp0operations-service\ENTRY"ARGS
set "XG_EXIT=%ERRORLEVEL%"
popd
if not "%XG_EXIT%"=="0" pause
exit /b %XG_EXIT%'''.replace('ENTRY',entry).replace('ARGS',options),False)
parts['启动本机运营中心.cmd']=launch('local.mjs')
parts['查看模拟店.cmd']=launch('preview-integrated.mjs',' --no-open')
parts['使用说明.txt']=txt(r'''星轨 R34 · 运营中心配套服务
Windows x64 · 自带 Node.js 和服务依赖 · 本机入口无需另装数据库

先将整个目录解压到短路径，例如 D:\XG34。请选新目录，保留原来的浏览器、数据和服务。两个入口均仅监听 127.0.0.1，不安装系统服务，不修改证书或防火墙。建议一次只开一个入口，分别使用独立浏览器配置，避免网站登录互相影响。

一、使用本机自用服务
双击「启动本机运营中心.cmd」。账号 xinggui，首次设置自己的密码，输入时不显示字符。请自行记好密码。之后沿用本目录的数据和账号。
网页访问 http://127.0.0.1:18456/tk
插件进入「个人中心」，地址填 http://127.0.0.1:18456 ，使用相同账号密码登录。不要在比特端 R5 的原配置操作。
本机自用服务从空库开始。没有旧店、广州账号或演示订单。商品管理使用自己配置的 AI，图文模型可能收费。只有已绑定、同站、在售且图文匹配的检测摘要才会归集。仅标题结果留在本机。操作指引在 notes 文件夹。
可选自备清单请将本目录的 owner-data.example.json 复制为 owner-data.json，按说明替换示例并重启服务。无需清单也能运行。
在窗口按回车，等待提示关闭。要备份时先正常退出，再复制整个 data 目录并保管好。不要公开分享启动后的目录。

二、只想体验有数据的页面
双击「查看模拟店.cmd」，在独立浏览器访问 http://127.0.0.1:18457/tk 。账号 xinggui-local，本次随机密码在窗口中显示。每次重启需要重新登录。插件若要体验模拟榜单，也填这个地址，不带 /tk。
模拟店保存在独立的「本机模拟数据」目录。查看资金、商品、选品、广告和视频时均使用模拟资料。此入口不接收商家绑定和商品回传，不会向平台投放或发布。结束时按回车。

三、原有独立服务器
包中另附正常服务入口 operations-service/server.mjs、网页、相邻 src、依赖和锁文件。现有 HTTPS 部署方式请看「服务维护.txt」。本次只交付文件，不部署，不要把本包直接覆盖到任何在用目录。''')
parts['服务维护.txt']=txt('''星轨 R34 · 服务维护说明
普通启动只需使用本机 CMD。以下供维护独立服务时参考，本次没有升级任何服务器。

服务源码与扩展来自同一整合提交 '''+meta['commit']+''' 。原生服务入口是 operations-service/server.mjs。相邻 src 目录为服务必需的共享模块。配套 Node.js 运行时位于 node。仅 Windows x64。模拟预览仅变更了端口。普通服务器入口使用原有配置。
在独立 Windows 主机上保留目录结构和独立的数据根目录。避免与原服务共享数据库。已有私有配置不在包内。按原方式由环境变量注入数据库、账号和证书，执行 node\\node.exe operations-service\\server.mjs 。
共享部署需使用 HTTPS。保留 XINGGUI_OPERATIONS_ORIGIN、XINGGUI_OPERATIONS_HOST、XINGGUI_OPERATIONS_PORT 及已配置的 PFX 和证书口令，反向代理可按原配置使用回环监听。数据库选用 XINGGUI_OPERATIONS_DB_DIR 或原 PostgreSQL 连接。新库才需要 XINGGUI_OPERATIONS_USERNAME 与 XINGGUI_OPERATIONS_PASSWORD。普通服务不开启模拟标志。可选清单路径为 XINGGUI_OPERATIONS_OWNER_DATA。
服务启动会初始化表结构，包括 operations_own_checks。迁移先备份应用、私有配置及数据库，先在可丢弃的副本验证。不能把模拟库当作日常库使用。回退需恢复成套服务和匹配的数据库快照。不要把本机数据库、密码、证书、密钥或浏览器配置打包给别人。''')
parts['来源.json']=(json.dumps(meta,ensure_ascii=False,indent=2)+'\n').encode('utf8')
parts['SHA256SUMS.txt']=txt('\n'.join(digest(data)+'  '+k for k,data in sorted(parts.items())),False)
dest=release/'星轨-R34-运营中心配套服务-Windows-x64.zip'
with ZipFile(dest,'x') as z:
    for k,data in sorted(parts.items()):
        assert len(k)<182,k
        write(z,'XG34-Service/'+k,data)
with ZipFile(dest) as z:
    extract(z,here/'service-final')
    for k,data in parts.items():assert (here/'service-final/XG34-Service'/k).read_bytes()==data,k
stage=here/'service-final/XG34-Service'
run([str(stage/'node/node.exe'),'--input-type=module','-e',"import './operations-service/server.mjs';import './operations-service/preview-integrated.mjs';console.log(process.version)"],cwd=stage,check=True)
print('Service',len(parts),dest.stat().st_size,digest(dest.read_bytes()),flush=True)
print('Shared',[k for k in parts if k.startswith('src/')])
