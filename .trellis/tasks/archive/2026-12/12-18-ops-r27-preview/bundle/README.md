# R27 本机模拟更新整包

构建点为 `57517c87c79f0284000d9192a4b33da970585870`。本目录只归档脚本，在单独的副本中签出构建点，将这些脚本复制到新的 `reports/ops-1218-r27`。命令从副本根目录运行。不要使用正式插件安装目录、比特配置或远端服务。

## 构建准备

- 需要 Windows x64、PowerShell、Git、Python 3、Node 22、配套浏览器测试依赖与本机 Chrome for Testing。
- `reports/operations-portable-runtimes/runtime/node` 应有 Node 22.24.0 的运行程序和许可。更新验证从 R6 至 R26 历史包的 out 目录读取测试用的旧插件。
- 需要能够读取锁文件对应的完整 npm 缓存。构建禁用网络安装和安装脚本。若缓存缺失，只在本次新建目录用完整离线缓存补齐 `npm ci`，从 `stage.py` 接续。不要覆盖已有包。
- 脚本对提交执行 git archive，校验本机预览资源、表格外链、文件数量、路径、解压件、隐私和版本。ZIP 时间会影响散列值，以对应包的 `SHA256SUMS.txt` 为准。

```powershell
$p = 'reports/ops-1218-r27'
node "$p/create-media.mjs"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$p/build.ps1" -Revision 57517c87c79f0284000d9192a4b33da970585870
python -X utf8 "$p/pack.py"
python -X utf8 "$p/verify-changes.py"
```

## 核对解压件

每一步通过后再继续。三个本机启动器共用回环端口，逐个启动和关闭。所有浏览器检查使用隔离配置。临时副本的预授权限不涵盖用户首次点击浏览器权限框。广告、视频、店铺与商品样本不会提交到真实平台。

```powershell
node tests/operations-progress-ui-smoke.mjs "$p/check/Xinggui-R27/星轨-206项进度对照.html" "$p/check"
node "$p/check_ext.mjs"
node "$p/verify-first.mjs"
node "$p/verify-first.mjs" --tabs
node "$p/verify-web.mjs"
node "$p/verify-shops.mjs"
node "$p/verify-media.mjs"
node "$p/verify-lifecycle.mjs"
node "$p/verify-transport.mjs"
node "$p/pair.mjs" --pregrant
node "$p/verify-account.mjs" 27 --pregrant
node "$p/verify-account.mjs" 27 --pregrant --previous
node "$p/verify-addon.mjs"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$p/update-check.ps1"
node "$p/stage-paired.mjs"
```

`verify-first.mjs` 先以未预授权的原包检查登录等待与请求数。`--tabs` 仅向临时副本授予本机回环权限，模拟两次延时授权答复，同时让另外两页排队登录。确认四页账号相同、服务只收到一次登录，退出后无新登录或网站弹窗。该项不验证人工点击浏览器的权限框。

`verify-media.mjs` 把模拟取消送至本机服务后，在浏览器丢弃回执。刷新后只有一次原操作和一次核对。`verify-account.mjs` 对照独立店铺模式的八个站点，验证忽略与还原前后的历史、在途资金以及会话边界。

最后一条命令逐一比对插件与配套服务，追加构建提交中的测试脚本后输出隔离副本名，填入下方的 $pair。`operations-service/acceptance-natural.mjs` 仅用于测试，不随程序交付。先用旧版副本保存浏览器配置、待核对操作和已完成记录，再核对原目录升级、会话失效后的恢复和跨账号隔离。

`--previous` 在更新任何旧版目录之前，取 R26 副本配 R27 服务重复八店流程。两次测试均单独启动服务，回环权限只授给临时副本。功能介绍从导航里实际展开菜单再到店铺管理，使用当前构建点的脚本。

`--account-ui` 在预授本机权限的独立临时配置里填写个人中心表单，按页面确认退出并重新登录。双配置应有 4 次实际登录，五配置加一次单独重登应有 11 次。核对每次登录成功，已保存的读取时间和定时任务保留。默认的直接后台调用模式保留。

```powershell
$pair = 'pair-r27-XXXXXX'
node "$p/upgrade-state.mjs" $pair 6 7 8 9 10 11
node "$p/upgrade-state.mjs" $pair 12 13 14 15 16 17 18 19 20 21 22 23 24 25 26
node "$p/upgrade-state.mjs" $pair --renew 7 15 16 17 18 19 20 21 22 23 24 25 26
node --test --test-concurrency=2 --test-reporter=spec "$p/$pair/operations-service/acceptance-sessions.mjs" "$p/$pair/operations-service/acceptance-session-writes.mjs"
node --test --test-concurrency=2 --test-reporter=spec "$p/$pair/operations-service/acceptance-concurrency.mjs" "$p/$pair/operations-service/acceptance-grants.mjs" "$p/$pair/operations-service/acceptance-history.mjs" "$p/$pair/tests/operations-binding.test.mjs" "$p/$pair/tests/operations-sync.test.mjs"
$env:TK_TEST_CHROME = (Resolve-Path -LiteralPath 'reports/tooling/chrome-win64/chrome.exe').Path
node --test --test-concurrency=1 --test-reporter=spec "$p/$pair/operations-service/acceptance-sheets.mjs" "$p/$pair/operations-service/acceptance-selection.mjs" "$p/$pair/operations-service/acceptance-penalty.mjs"
node "$p/$pair/operations-service/acceptance.mjs"
node "$p/$pair/operations-service/acceptance.mjs" --advice
node "$p/$pair/operations-service/acceptance-natural.mjs" --account-ui
node "$p/$pair/operations-service/acceptance-natural.mjs" --five --account-ui
node "$p/$pair/operations-service/acceptance-commerce.mjs" --marker-minute
node "$p/$pair/operations-service/acceptance-commerce.mjs" --markers
node "$p/$pair/operations-service/acceptance-commerce.mjs" --partial
node "$p/$pair/operations-service/acceptance-commerce.mjs" --limits
node "$p/$pair/operations-service/acceptance-commerce.mjs" --badges
node "$p/$pair/operations-service/acceptance-commerce.mjs" --silent
```

`--marker-minute` 复用 `--markers` 的两店和两页签流程，并等到首次记录的相对时间至少跨过一分钟后刷新。比较具体同步时间、站点、各单元格、操作状态和服务快照，确认相对提示确实变化。请用本归档提交的 `operations-service/acceptance-commerce.mjs` 与 `tests/operations-commerce-markers.mjs` 作为这项测试的脚本。

`--badges` 使用本归档提交的 `tests/operations-commerce-badges.mjs`。保留两个模拟商家页，通过个人中心退出和重登，检查不同站点的相同商品号是否分别清空、重新检查授权并恢复自己的提示。测试只使用本机模拟的风险样本。

## 真实时间复验

先用 `verify-changes.py` 对比 R26 和 R27 的插件及随包服务。去掉版本号后插件文件应全部一致。预览服务按文件对照构建点，启动器只绑定本机回环端口 18450。网页核对功能介绍、跨店风险、样表、选品、在途估值和广告连接。`preview-shops.mjs` 来自提交内的服务目录。`penalty-samples.mjs` 只加入隔离验收副本，随包启动器不提供处罚补查清单。长时间验收只记在实际运行的版本下。

在上面的 $p、$pair 和 TK_TEST_CHROME 环境中按需分别运行以下场景。期间不要修改时钟、休眠或切换默认配置。脚本开头输出的独立 result.json 可查看已经通过的阶段，最终取进程退出状态和完整检查记录。首项验证个人中心重登后的定时检查。另两项单独验证风险提示重新读取、限流恢复。最后一项为可选的完整 20 小时流程，见 R17 和 R18 验收。

```powershell
node "$p/$pair/operations-service/acceptance-natural.mjs" --natural --account-ui
node "$p/$pair/operations-service/acceptance-commerce.mjs" --badges --natural
node "$p/$pair/operations-service/acceptance-commerce.mjs" --limits --natural
node "$p/$pair/operations-service/acceptance-commerce.mjs" --natural
```
