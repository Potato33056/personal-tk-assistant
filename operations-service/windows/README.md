# 星轨运营中心 Windows 局域网部署

从开发源码准备联测 R2 网页时，保留 `operations-service` 与 `src` 的相对位置。`src` 中需要 `operations-model.js`、`operations-ui.js`，新版外观另用 `ui-theme.css`、`operations-workspace.css`、`ui-appearance.js`。缺少外观资源时网页保留基础浅色显示。插件联测 ZIP 不更新主机或证书。下表为脚本默认值，已配置环境沿用主机实际输出的验收地址。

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

3. 用浏览器打开同一地址的首页，登录专用验收账号。随后用独立 Chrome 测试配置加载星轨验收构建，从「店铺管理 → TK运营中心」填同一服务地址，用同一星轨账号直登。先核对两个浏览器都能打开看板，再进入模拟店验收。

如果主机能打开健康地址而另一台不能，先核对两台电脑在同一局域网且端口没有被本机防火墙阻止。如需配置防火墙，由主机管理员为实际绑定地址和端口创建局域网入站规则。以下示例适用于受信任的 Windows 专用网络。 [Windows 防火墙规则说明](https://learn.microsoft.com/windows/security/operating-system-security/network-security/windows-firewall/configure-with-command-line)

```powershell
New-NetFirewallRule -DisplayName '星轨运营中心验收' -Direction Inbound -Action Allow `
  -Profile Private -Protocol TCP -LocalAddress 192.168.1.20 -LocalPort 4337 -RemoteAddress LocalSubnet
```

## 日常数据目录

日常服务使用 `-Mode Work` 启动，仍使用同一台主机的局域网地址，配置日常账号并信任该环境单独生成的公开证书。当前阶段只启用验收环境做模拟店测试。需要备份时先停止服务，再复制对应环境目录。地址变更时先保留旧 `tls` 目录并移开，按新地址启动后重新核对公开证书。数据库目录继续沿用。
