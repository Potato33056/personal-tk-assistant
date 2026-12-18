# 星轨运营中心 Windows 局域网部署

从开发源码准备联测网页时，保留 `operations-service` 与 `src` 的相对位置。插件联测 ZIP 不更新主机或证书。下表为脚本默认值，已配置环境沿用主机实际输出的验收地址。

- [2026-12-18 · 九站类目](../../notes/operations-same-account-handoff.md#ops-selection-countries)需同版 `server.mjs`、`selection-samples.mjs` 与 `web-selection*.js`，含新文件 `web-selection-menus.js` 和默认泰国入口 `web-selection-th.js`。星轨个人使用不限次数。仅本机回环模拟服务可启用选品样例。独立的 `read-mcp.mjs --sample` 和 `read-grants.mjs` 一起更新。未改库表或在用主机。
- [2026-12-16 · 申诉和付款状态](../../notes/operations-same-account-handoff.md#ops-public-status)需配套服务和插件。新文件 `web-finance-status.js` 供服务筛选和网页明细共用，原有 `src/operations-model.js` 与健康模块同步更新。无需迁库，R8 及旧主机未变。
- [2026-12-16 · 首次使用](../../notes/operations-same-account-handoff.md#ops-first-install)需同版 `server.mjs`、`index.html`、`web.js`、`web-dashboard.js`、`web-shell.js` 和原配套 `src/operations-ui.js`。服务进程可选配置 `XINGGUI_OPERATIONS_PLUGIN_SITE`，填写自行维护且可公开的星轨 HTTPS 安装页。地址会出现在访客页面中，勿包含私有信息、凭据、查询参数或片段。未配置或无效时「下载插件」停用。此项不开设文件服务，不自动更新插件。在正式地址可用前继续使用随包文件。已交付 R7、广州和比特 R5 不变。

- [2026-12-16 · R7](../../notes/operations-same-account-handoff.md#ops-money-partial)的「启动本机运营中心.cmd」使用内存库，只监听 `127.0.0.1:18437`。关闭即清除临时服务端数据。已有主机要显示本次资金分项，需配套同版 `web-finance.js`、`web-money.js` 及 `web.css`。未改数据库或既有主机。

- [2026-12-16 · 侵权检测结果回读](../../notes/operations-same-account-handoff.md#ops-check-receipts)需同版 `product-risk.mjs` 及相邻 `src/operations-infringement-result.js`。后者供服务内部导入，继续保留原目录权限。不改表结构或增加在线检测接口。

- [2026-12-16 · 资金明细](../../notes/operations-same-account-handoff.md#ops-money-view)需同版 `server.mjs`、`web.js`、`web.css`、`web-layout.css` 和 `web-*.js`。新增的 `web-demo-finance.js` 已登记到静态清单，只用于演示。账户明细沿用原接口。无需迁移数据库，本轮没有更新主机。

- [2026-12-16 · 选店和统计](../../notes/operations-same-account-handoff.md#ops-shop-scope)需同版 `server.mjs`、`web.js`、`web-layout.css` 和 `web-*.js`。新增 `web-shop-picker.js` 与 `web-demo-violations.js`，均已在静态文件清单中登记。代理继续保留店铺、筛选和分页参数。本轮只在隔离环境验收。

- [2026-12-16 · 选品类目](../../notes/operations-same-account-handoff.md#ops-selection-tree)和[判罚商品](../../notes/operations-same-account-handoff.md#ops-penalty-link)沿用下列配套文件。网页需带上同版 `server.mjs`、`product-risk.mjs`、`web.js`、`web-*.js`、`web-layout.css` 和 `web-selection.css`。新增 `web-selection-tree.js` 和 `web-selection-th.js`，服务已登记这两个静态文件。未新增服务接口、数据库表或第三方凭据，未更新在用主机。

- [2026-12-15 · 登录后菜单和个人词库导入](../../notes/operations-same-account-handoff.md#ops-auth-pages)须成套更新 `server.mjs`、`product-risk.mjs`、`index.html`、`web.js`、`web-layout.css` 及同版 `web-*.js`，含新增 `web-ads.js`、`web-selection.js` 和配套 `web-selection.css`。代理保留 `/tk/ads/publish` 的 `tab=data`、`tab=accounts` 参数、`/tk/ads/bc` 和 `POST /api/v1/keywords/import`。服务逐批核验个人词，无需新表或第三方凭据。仅本机模拟验证，未更新在用主机。

- [2026-12-15 · 商品及风险 155～206](../../notes/operations-same-account-handoff.md#ops-products)在下列各批文件之上更新 `server.mjs`、`shop-summary.mjs`、`index.html`、`web.js`、两份网页样式和全套 `web-*.js`。新增 `product-sync.mjs`、`product-risk.mjs`、`web-products.js`、`web-product-demo.js`、`web-product-model.js`。服务启动还依赖相邻 `src/operations-product-fingerprint.js`、`src/operations-infringement-result.js`。这两个模块供服务内部加载，无需公开目录。
- 保留 `/tk/products`、`/tk/keywords`、`/tk/penalty-library`、`/tk/selection`、`/tk/ads`、`/tk/ads/rules` 的直达、刷新与查询参数。首次启动扩展账号开关和商品、回执、证据及词库表。升级前成套备份数据库和服务，配套插件只有在服务确认版本后才提交完整读取的商品。当前仅本机模拟验收。
- [2026-12-15 · 数据大盘和原五页 96～116、121～126](../../notes/operations-same-account-handoff.md#ops-dashboard)需同时更新 `index.html`、`server.mjs`、`web.js`、`web.css`、`web-layout.css` 与 `web-*.js`，含 shell、overview、charts、intro。原版账号、外站和网页演示不替代星轨会话。
- [2026-12-15 · 保证金、在途与回款 130～154](../../notes/operations-same-account-handoff.md#ops-finance)新增 `finance-summary.mjs`、`web-table.js`、`web-money.js`、`web-finance.js`，更新服务、摘要、网页全套模块和样式。代理保留 `/tk/deposits`、`/tk/funds` 与所有筛选参数。配套插件新增两个 `operations-finance-*.js`。版本不匹配不读取新资金项。升级前核对数据范围、备份旧库及服务。本轮未部署。
- [店铺摘要 117～120、127～129](../../notes/operations-same-account-handoff.md#ops-shop-summary)在 86～93 文件基础上新增同目录 `shop-summary.mjs`。同时更新 `server.mjs`、五个 `web-*.js`、`web.css` 和插件。首次启动增加两列摘要和独立序列，升级前备份程序和旧库。旧网页及已绑定站点没有摘要时，仍保留原有健康数据。此次仅本机模拟验收，未更新主机。
- 专项 86～93 需配套更新 `server.mjs`、`index.html`、`web.js`、`web.css` 以及 `web-dashboard.js`、`web-details.js`、`web-demo.js`、`web-filters.js`、`web-metrics.js`。`src` 需要同版 `operations-model.js` 和 `operations-ui.js`，一并复制 `shop-health-model.js`、`shop-health-suggestion.js`、`ui-theme.css`、`operations-workspace.css`、`ui-appearance.js`。缺少地区模块时显示代码和绝对时间，缺少建议模块时按纯文本展示，缺少外观资源时保留基础浅色。
- 使用反向代理时，保留 `/` 及登录查询参数、原静态资源和 API，转发 `/tk`、`/tk/intro`、`/tk/shops`、`/tk/health`、`/tk/violations` 及筛选参数。新增的五个 `/web-*.js` 和 `/src/operations-model.js`、`/src/operations-ui.js`、`/src/shop-health-model.js`、`/src/shop-health-suggestion.js` 由服务按文件名提供。无需公开源码目录。
- 启动后用模拟账号直接打开子页面并刷新，核对首次引导、单向登录、待办与店铺范围。见[网页分区交接](../../notes/operations-same-account-handoff.md#ops-86-93)。
- [专项 78～85](../../notes/operations-same-account-handoff.md#ops-78-85)需要同版服务、网页和插件。服务首次启动会扩展 `operations_bindings` 并创建 `operations_binding_sites`。升级前停服并保留原服务与数据库的成套副本，回退时一并还原。旧服务无法识别新增的搁置和撤销标记。既有站点只在后续明确绑定或授权同步时建立关系，不能按名称或计时时间推断。
- 仅在独立模拟库验证解除绑定。普通服务拒绝该写入，切勿为普通库开启 `XINGGUI_OPERATIONS_FIXTURES`。本批未部署到广州或比特 R5。

第二台 Windows 电脑运行 HTTPS 服务和数据库，两台电脑用同一个局域网地址和星轨账号。主机需要 Node.js 22 或更新版本和 PowerShell 7。数据库沿用共享服务的 PostgreSQL 表结构，由 Node 进程通过 PGlite 保存到本机磁盘。一个数据目录由一个服务进程使用。 [PGlite 文件系统说明](https://pglite.dev/docs/filesystems)

| 环境 | 默认端口 | 默认目录 | 账号 |
| --- | --- | --- | --- |
| `Acceptance` | 4337 | `%LOCALAPPDATA%\XingguiOperations\acceptance` | 专用模拟验收账号 |
| `Work` | 4336 | `%LOCALAPPDATA%\XingguiOperations\work` | 本人日常星轨账号 |

## 在主机启动验收服务

1. 解压部署目录，进入 `operations-service`。如果目录里还没有 `node_modules`，先运行 `npm.cmd ci --omit=dev --ignore-scripts`。
2. 从本机有线或 Wi-Fi 网卡获取第二台电脑的局域网 IPv4。把下面的示例地址替换成该地址。两台电脑都使用启动时显示的同一个 HTTPS 地址。

   ```powershell
   pwsh -NoProfile -File .\windows\Start-Operations.ps1 -Mode Acceptance -LanAddress 192.168.1.20
   ```

3. 首次启动时输入专用的星轨验收账号和密码。服务初始化后，重启会直接读取已有账号、绑店和同步结果。按 Ctrl+C 停止服务。

有稳定且两台电脑都能解析的局域网主机名时，可以使用 `-LanAddress <主机名> -BindAddress <局域网IPv4>`。端口可用 `-Port` 指定，数据根目录可用 `-DataRoot` 指定。验收与日常环境始终分为 `acceptance` 和 `work` 两个目录。

## 在两台电脑检查连接

1. 从主机的 `acceptance\tls` 只取公开的 `operations-ca.cer`。在两台电脑核对它的 SHA-256，确认与主机上生成的文件一致。主机上的 PFX 文件和口令留在主机。
2. 在运行 Chrome 的 Windows 账号下导入该公开证书。先在主机上打开健康地址，再在另一台电脑打开同一个地址。验收服务的 `/api/health` 应显示 `ok` 和 `fixtures` 均为 `true`。 [Windows 证书导入说明](https://learn.microsoft.com/powershell/module/pki/import-certificate)

   ```powershell
   Get-FileHash -Algorithm SHA256 .\operations-ca.cer
   Import-Certificate -FilePath (Resolve-Path .\operations-ca.cer) -CertStoreLocation 'Cert:\CurrentUser\Root'
   Invoke-RestMethod 'https://192.168.1.20:4337/api/health'
   ```

3. 用浏览器打开同一地址的 `/tk`，登录专用验收账号。随后用独立 Chrome 测试配置加载星轨验收构建，在「个人中心」核对同一服务地址、登录同一星轨账号。从「店铺管理 → TK运营中心」检查能否直达网页。先核对两个浏览器都能打开大盘，再进入模拟店验收。

如果主机能打开健康地址而另一台不能，先核对两台电脑在同一局域网且端口没有被本机防火墙阻止。如需配置防火墙，由主机管理员为实际绑定地址和端口创建局域网入站规则。以下示例适用于受信任的 Windows 专用网络。 [Windows 防火墙规则说明](https://learn.microsoft.com/windows/security/operating-system-security/network-security/windows-firewall/configure-with-command-line)

```powershell
New-NetFirewallRule -DisplayName '星轨运营中心验收' -Direction Inbound -Action Allow `
  -Profile Private -Protocol TCP -LocalAddress 192.168.1.20 -LocalPort 4337 -RemoteAddress LocalSubnet
```

## 日常数据目录

日常服务使用 `-Mode Work` 启动，仍使用同一台主机的局域网地址，配置日常账号并信任该环境单独生成的公开证书。当前阶段只启用验收环境做模拟店测试。需要备份时先停止服务，再复制对应环境目录。地址变更时先保留旧 `tls` 目录并移开，按新地址启动后重新核对公开证书。数据库目录继续沿用。
