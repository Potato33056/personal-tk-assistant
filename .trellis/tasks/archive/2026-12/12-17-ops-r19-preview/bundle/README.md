# R19 本机模拟更新整包

构建点为 `782614eae8a8ae390fab8c06d18255baf408ffe2`。本目录只归档脚本，在单独的副本中签出构建点，将这些脚本复制到新的 `reports/ops-1217-r19`。命令从副本根目录运行。不要使用正式插件安装目录、比特配置或远端服务。

## 构建准备

- 需要 Windows x64、PowerShell、Git、Python 3、Node 22、配套浏览器测试依赖与本机 Chrome for Testing。
- `reports/operations-portable-runtimes/runtime/node` 应有 Node 22.24.0 的运行程序和许可。更新验证从 R6 至 R18 历史包的 out 目录读取测试用的旧插件。
- 需要能够读取锁文件对应的完整 npm 缓存。构建禁用网络安装和安装脚本。若缓存缺失，只在本次新建目录用完整离线缓存补齐 `npm ci`，从 `stage.py` 接续。不要覆盖已有包。
- 脚本对提交执行 git archive，校验本机预览资源、表格外链、文件数量、路径、解压件、隐私和版本。ZIP 时间会影响散列值，以对应包的 `SHA256SUMS.txt` 为准。

```powershell
$p = 'reports/ops-1217-r19'
node "$p/create-media.mjs"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$p/build.ps1" -Revision 782614eae8a8ae390fab8c06d18255baf408ffe2
python -X utf8 "$p/pack.py"
python -X utf8 "$p/verify-changes.py"
```

## 核对解压件

每一步通过后再继续。三个本机启动器共用回环端口，逐个启动和关闭。所有浏览器检查使用隔离配置。临时副本的预授权限不涵盖用户首次点击浏览器权限框。广告、视频、店铺与商品样本不会提交到真实平台。

```powershell
node tests/operations-progress-ui-smoke.mjs "$p/check/Xinggui-R19/星轨-206项进度对照.html" "$p/check"
node "$p/check_ext.mjs"
node "$p/verify-web.mjs"
node "$p/verify-shops.mjs"
node "$p/verify-media.mjs"
node "$p/verify-lifecycle.mjs"
node "$p/verify-transport.mjs"
node "$p/pair.mjs" --pregrant
node "$p/verify-account.mjs" 19 --pregrant
node "$p/verify-addon.mjs"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$p/update-check.ps1"
node "$p/stage-paired.mjs"
```

`verify-media.mjs` 把模拟取消送至本机服务后，在浏览器丢弃回执。刷新后只有一次原操作和一次核对。`verify-account.mjs` 对照独立店铺模式的八个站点，验证忽略与还原前后的历史、在途资金以及会话边界。

最后一条命令逐一比对插件与配套服务，追加测试脚本后输出隔离副本名，填入下方的 $pair。先用旧版副本保存浏览器配置、待核对操作和已完成记录，再核对原目录升级、会话失效后的恢复和跨账号隔离。

```powershell
$pair = 'pair-r19-XXXXXX'
node "$p/upgrade-state.mjs" $pair 6 7 8 9 10 11
node "$p/upgrade-state.mjs" $pair 12 13 14 15 16 17 18
node "$p/upgrade-state.mjs" $pair --renew 7 15 16 17 18
node --test --test-concurrency=2 --test-reporter=spec "$p/$pair/operations-service/acceptance-concurrency.mjs" "$p/$pair/operations-service/acceptance-grants.mjs" "$p/$pair/operations-service/acceptance-history.mjs" "$p/$pair/tests/operations-binding.test.mjs" "$p/$pair/tests/operations-sync.test.mjs"
$env:TK_TEST_CHROME = (Resolve-Path -LiteralPath 'reports/tooling/chrome-win64/chrome.exe').Path
node "$p/$pair/operations-service/acceptance.mjs"
node "$p/$pair/operations-service/acceptance-commerce.mjs" --markers
node "$p/$pair/operations-service/acceptance-commerce.mjs" --silent
```

## 真实时间复验

先用 `verify-changes.py` 对比 R18 和 R19 的插件及随包服务。排期页面和本机启动脚本的差异单列。长时间验收只记在实际运行的版本下。

可在两个终端中使用上面的 $p、$pair 和 TK_TEST_CHROME 环境，在隔离配置中分别运行下列两个命令。期间不要修改时钟、休眠或切换默认配置。脚本开头输出的独立 result.json 可查看已经通过的阶段，最终取进程退出状态和完整检查记录。

```powershell
node "$p/$pair/operations-service/acceptance-natural.mjs" --natural
node "$p/$pair/operations-service/acceptance-commerce.mjs" --natural
```
