# R29 本机模拟更新整包

构建点为 `665298617f07e437ca15b8993f90fd2fc4810a48`。在单独的副本中签出构建点，将这些脚本复制到新的 `reports/ops-1218-r29`。命令从副本根目录运行。不要使用正式插件安装目录、比特配置或远端服务。脚本只修改本次隔离目录中的插件副本。

## 构建准备

- 需要 Windows x64、PowerShell、Git、Python 3、Node 22、配套浏览器测试依赖与本机 Chrome for Testing。
- `reports/operations-portable-runtimes/runtime/node` 应有 Node 22.24.0 的运行程序和许可。更新验证从 R6 至 R28 历史包的 out 目录读取测试用的旧插件。R28 的 preview 文件用于核对本次改动。
- 需要能够读取锁文件对应的完整 npm 缓存。构建禁用网络安装和安装脚本。若缓存缺失，只在本次新建目录用完整离线缓存补齐 `npm ci`，从 `stage.py` 接续。不要覆盖已有包。
- 脚本对提交执行 git archive，校验本机预览资源、表格外链、文件数量、路径、解压件、隐私和版本。ZIP 时间会影响散列值，以对应包的 `SHA256SUMS.txt` 为准。

```powershell
$p = 'reports/ops-1218-r29'
node "$p/create-media.mjs"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$p/build.ps1" -Revision 665298617f07e437ca15b8993f90fd2fc4810a48
python -X utf8 "$p/pack.py"
python -X utf8 "$p/verify-changes.py"
python -X utf8 "$p/verify-list.py"
```

## 核对解压件

每一步通过后再继续。三个本机启动器共用回环端口，逐个启动和关闭。所有浏览器检查使用隔离配置。临时副本的预授权限不涵盖用户首次点击浏览器权限框。广告、视频、店铺与商品样本不会提交到真实平台。

```powershell
node tests/operations-progress-ui-smoke.mjs "$p/check/Xinggui-R29/星轨-206项进度对照.html" "$p/check"
node "$p/check_ext.mjs"
node "$p/verify-first.mjs"
node "$p/verify-first.mjs" --tabs
node "$p/verify-web.mjs"
node "$p/verify-shops.mjs"
node "$p/verify-media.mjs"
node "$p/verify-lifecycle.mjs"
node "$p/verify-transport.mjs"
node "$p/pair.mjs" --pregrant
node "$p/verify-account.mjs" 29 --pregrant
node "$p/verify-account.mjs" 29 --pregrant --previous
node "$p/verify-addon.mjs"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$p/update-check.ps1"
node "$p/stage-paired.mjs"
```

`verify-first.mjs` 先以未预授权的原包检查登录等待与请求数。`--tabs` 仅向临时副本授予本机回环权限，模拟两次延时授权答复，同时让另外两页排队登录。确认四页账号相同、服务只收到一次登录，退出后无新登录或网站弹窗。该项不验证人工点击浏览器的权限框。

`verify-media.mjs` 把模拟取消送至本机服务后，在浏览器丢弃回执。刷新后只有一次原操作和一次核对。`verify-account.mjs` 对照独立店铺模式的八个站点，验证忽略与还原前后的历史、在途资金以及会话边界。

最后一条命令逐一比对插件与配套服务，追加构建提交中的测试脚本后输出隔离副本名，填入下方的 $pair。`operations-service/acceptance-natural.mjs` 仅用于测试，不随程序交付。先用旧版副本保存浏览器配置、待核对操作和已完成记录，再核对原目录升级、会话失效后的恢复和跨账号隔离。

`--previous` 在更新任何旧版目录之前，取 R28 副本配 R29 服务重复八店流程。两次测试均单独启动服务，回环权限只授给临时副本。功能介绍从导航里实际展开菜单再到店铺管理，使用当前构建点的脚本。

`--account-ui` 在预授本机权限的独立临时配置里填写个人中心表单，按页面确认退出并重新登录。双配置应有 4 次实际登录，五配置加一次单独重登应有 11 次。核对每次登录成功，已保存的读取时间和定时任务保留。默认的直接后台调用模式保留。

```powershell
$pair = 'pair-r29-XXXXXX'
node "$p/upgrade-state.mjs" $pair 6 7 8 9 10 11
node "$p/upgrade-state.mjs" $pair 12 13 14 15 16 17 18 19 20 21 22 23 24 25 26 27 28
node "$p/upgrade-state.mjs" $pair --renew 7 15 16 17 18 19 20 21 22 23 24 25 26 27 28
node "$p/upgrade-state.mjs" $pair --rollback 6 7 16 28
node "$p/upgrade-state.mjs" $pair --rollback --renew 7 28
node "$p/verify-scope.mjs" $pair
node --test --test-concurrency=2 --test-reporter=spec "$p/$pair/tests/operations-disconnect-read.test.mjs" "$p/$pair/tests/operations-finance-read.test.mjs" "$p/$pair/tests/operations-product-catalog.test.mjs" "$p/$pair/tests/operations-sample-sheet.test.mjs"
node "$p/verify-parity.mjs" $pair
node --test --test-concurrency=2 --test-reporter=spec "$p/$pair/tests/operations-summary-read.test.mjs" "$p/$pair/tests/operations-summary-sync.test.mjs" "$p/$pair/tests/operations-summary-service.test.mjs" "$p/$pair/tests/operations-read-tools.test.mjs"
node --test --test-concurrency=2 --test-reporter=spec "$p/$pair/operations-service/acceptance-sessions.mjs" "$p/$pair/operations-service/acceptance-session-writes.mjs"
node --test --test-concurrency=2 --test-reporter=spec "$p/$pair/operations-service/acceptance-concurrency.mjs" "$p/$pair/operations-service/acceptance-grants.mjs" "$p/$pair/operations-service/acceptance-history.mjs" "$p/$pair/tests/operations-binding.test.mjs" "$p/$pair/tests/operations-sync.test.mjs"
$env:TK_TEST_CHROME = (Resolve-Path -LiteralPath 'reports/tooling/chrome-win64/chrome.exe').Path
node --test --test-concurrency=1 --test-reporter=spec "$p/$pair/operations-service/acceptance-sheets.mjs" "$p/$pair/operations-service/acceptance-selection.mjs" "$p/$pair/operations-service/acceptance-penalty.mjs"
node "$p/$pair/operations-service/acceptance.mjs"
node "$p/$pair/operations-service/acceptance.mjs" --advice
node "$p/$pair/operations-service/acceptance-natural.mjs" --account-ui
node "$p/$pair/operations-service/acceptance-natural.mjs" --five --account-ui
```

`--rollback` 只在新建的临时插件目录里执行。关闭测试浏览器，另存 R29，复制本轮生成的备份回原位置，重开旧版后再次升级到 R29。两次重开均核对版本、扩展 ID、外观、登录偏好、定时记录、待核对任务、旧请求状态及到期后的归档。保留各次备份及首次升级的文件。此流程只检查本机扩展文件和浏览器配置，未迁移或回退服务器数据库。

`verify-scope.mjs` 用配对副本的模拟店，检查从健康卡片进入违规列表、分页、按已应用筛选下载样表和浏览器返回。逐条比较记录编号、页序和所属站点，保留应用前的搜索输入。此处核对的是 R29 的行为，原站公开演示的单店与分组跳转差异另列于开发交接。

## 证据范围

- `verify-changes.py` 对比 R28 与 R29。归一版本号后插件只变更 `operations-finance-values.js`。配套服务变更的是启动器、`server.mjs`、`web-product-model.js` 和 `web-products.js`。逐个核对解压件和源码。
- `verify-list.py` 核对内外两份 SHA-256、工作簿和独立清单。逐条比对 64 个原编号、事项、进度、已验内容和缺口，单独校对缺原版依据的 13 个编号。
- `verify-parity.mjs` 依赖与仓库并列的本地 `tk-aurora-3.3.2-audit/recovered`。只在临时测试脚本中改为指向该目录，读取原包工厂并用模拟输入复核退款、金额和店铺摘要。普通副本跳过的六个原包用例在这里执行。交付包不含极光代码。
- 本机预览只绑定回环端口 18450。`penalty-samples.mjs` 仅供隔离测试使用。自然运行一至二十小时的记录按版本单列，R28 的观察不计入 R29。
