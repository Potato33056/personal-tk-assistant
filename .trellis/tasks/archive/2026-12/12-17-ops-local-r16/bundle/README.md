# R16 本机模拟更新包的构建和验证

对应提交 `568a00bf2b46bd96b47f9845113664d06eeb3231`。在包含该提交及历史的独立副本中复现，先将这里的脚本复制到新的 `reports/ops-1217-r16`，以下命令从副本根目录运行。不要将归档目录作为工作目录。仓库只记录脚本，原始包、运行时、临时浏览器配置和测试副本均在本机。

## 构建条件

- Windows x64、PowerShell、Git、Python 3、Node.js、锁定依赖的本机 npm 缓存、测试用 Chromium 和仓库浏览器测试依赖。
- 便携 Node 22.24.0 和许可证位于 `reports/operations-portable-runtimes/runtime/node`。R6 至 R15 的历史包保留在原各自的 reports 目录，旧版测试只读取其 out 文件。构建不访问真实店铺、比特、云端或正式包。
- `build.ps1` 只对当前精确提交执行 Git 归档，拒绝复用构建产物。npm 保持离线并禁用安装脚本。若环境的 npm 缓存为空，可在同一构建目录使用已有的完整离线缓存完成安装，接续运行 stage.py。
- `pack.py` 创建新 ZIP，解压核对清单、路径、私有文件、逐文件散列及旧包版本。文件时间会影响重建的 ZIP 散列。本次二进制的校验值以同批 SHA256SUMS.txt 为准。

```powershell
$p = 'reports/ops-1217-r16'
node "$p/create-media.mjs"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$p/build.ps1" -Revision 568a00bf2b46bd96b47f9845113664d06eeb3231
python -X utf8 "$p/pack.py"
```

## 解压件验收

同一批以创建成功且校验通过为前提，脚本依次运行，出现错误时先核对原因。启动器检查仅占用回环地址。浏览器用独立配置，pair 的预授权仅加在临时测试副本中，不覆盖用户首次点击浏览器权限弹窗的实测。

```powershell
node tests/operations-progress-ui-smoke.mjs "$p/check/Xinggui-R16/星轨-206项进度对照.html" "$p/check"
node "$p/check_ext.mjs"
node "$p/verify-web.mjs"
node "$p/verify-shops.mjs"
node "$p/verify-media.mjs"
node "$p/verify-lifecycle.mjs"
node "$p/verify-transport.mjs"
node "$p/pair.mjs" --pregrant
node "$p/verify-addon.mjs"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$p/update-check.ps1"
node "$p/stage-paired.mjs"
```

最后一条命令逐一校验新版插件和服务文件，追加测试所需脚本到新副本。将其返回的第一段目录名作为下方 $pair 的值，使用本轮生成的旧版备份验证跨版保留。只在老版本副本中放入模拟数据，升级后检查原有配置和待核对任务，禁止发起实际商品操作。

```powershell
$pair = 'pair-r16-XXXXXX'
node "$p/upgrade-state.mjs" $pair 6 7 8 9 10 11
node "$p/upgrade-state.mjs" $pair 12 13 14 15
node "$p/upgrade-state.mjs" $pair --renew 7 15
node --test --test-concurrency=1 --test-reporter=spec "$p/$pair/tests/operations-sync.test.mjs" "$p/$pair/tests/operations-binding.test.mjs" "$p/$pair/operations-service/acceptance-history.mjs" "$p/$pair/operations-service/acceptance-grants.mjs" "$p/$pair/operations-service/acceptance-concurrency.mjs"
$env:TK_TEST_CHROME = (Resolve-Path -LiteralPath 'reports/tooling/chrome-win64/chrome.exe').Path
node "$p/$pair/operations-service/acceptance.mjs"
```
