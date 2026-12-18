# R32 Windows x64 本机模拟体验包

本目录只归档源码和清单。ZIP、图片、浏览器、数据库及生成的文件留在本机忽略目录。R32 的整合提交为 `f023e34`，两个父提交为 `f3e28fc` 和 `eb82981`，见 `source.json`。请在包含本地整合提交的仓库副本中复建。禁止覆盖已交付目录。

## 复建

1. 将本目录复制为新的 `reports/ops-1218-r32`。使用 Windows、PowerShell、Node 22、Python 3.14、已安装的服务依赖和 Playwright Core 1.65.1。保留 R30 整合包和本机 Chrome for Testing，来源散列见 `runtime.py`。以下命令均在仓库根目录调用，脚本路径均以 `reports/ops-1218-r32/` 开头。
2. 运行 `node tools/operations-progress.mjs f3e28fc`。运行 `python -X utf8 reports/ops-1218-r32/runtime.py`。对照归档的 `source.json`，用文件中的完整运营提交、商品提交顺次作为两个参数运行 `combine.py`。脚本比较两份 Git 树和共同祖先，插件只在新目录构建，核对原文件、内层 ZIP 和版本。`check-branch.py` 在仓库同级导出另一份只用已提交内容的临时测试目录，需要保留与原包的相对位置。在该目录运行 `node --test --test-concurrency=1 --test-reporter=spec tests/*.test.mjs`。仅在核对路径后将本次新建的测试目录移回本次报告目录。
3. 设 `TK_TEST_CHROME` 为仓库 `reports/tooling/chrome-win64/chrome.exe` 的绝对路径，`TK_DH_ENTRY_SHOTS` 为本次报告目录的 `shots` 绝对路径。在 `combined` 运行 `node tests/duohong-live-desk-smoke.mjs`，并同样运行 `duohong-desk`、`duohong-model-save`、`duohong-orders`、`duohong-ui` 和 `platform-drawer` 对应的 `-smoke.mjs`。只用隔离模拟页面。第一组同时提供图解用的三张截图。
4. 回仓库根目录运行 `node reports/ops-1218-r32/practice/build.mjs` 和同目录 `check.mjs`。要求八组窗口尺寸及两张订单都通过。练习中使用本地模拟目录，在内存中保留各自状态，不加载多鸿链接。
5. 运行 `python -X utf8 reports/ops-1218-r32/release.py joint1`。在端口 18453 空闲时运行 `node reports/ops-1218-r32/verify.mjs joint1`、同目录 `verify-guide.mjs joint1`，对 `joint1/check/Xinggui/启动星轨.cmd` 连续两次传入 `--verify`。再次运行 `practice/check.mjs`，以报告中的 `joint1` 和 `joint1/check/Xinggui` 两个相对路径为参数，核对成品练习。
6. 在报告目录的独立副本上，使用 `upgrade-joint.mjs --rollback 31 30 29` 和 `upgrade-joint.mjs --renew --rollback 31`。测试需要 R29、R30 和 R31 的指定检查副本。只复制模拟插件文件到临时目录，不接管已安装的配置。
7. `unpack.py joint1` 仅可解开此次交付的确切 ZIP，第二次逐文件核对后保留一份空白启动环境。复建时截图可能有细微差异。其他 ZIP 先重新验证并记录自身散列。

## 用 R31 生成同一份 R32 压缩包

以两份指定的 R31 原包和本次 R32 为输入。用 Python 运行 `incremental/delta.py`、`incremental/build.py`，再用 Node 运行 `incremental/check.mjs`。仅在输入和输出散列吻合时发布。HTML 内嵌不同的字节、偏移和两端每块 4 MiB 的 SHA-256。浏览器逐块核对后才提供另存入口。原包只读。记录错误输入、停止、主题切换、两次实际下载的长度与整包校验。
