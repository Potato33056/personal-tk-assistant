# R33 完整扩展更新和 Windows x64 本机模拟体验

本目录只归档源码和清单。ZIP、图片、浏览器、数据库及生成的文件留在本机忽略目录。R33 的整合提交为 `870d9a2`，两个父提交为 `36abbce` 和 `3b73108`。工作台的功能提交是 `4292150`，到该分支头仅增加任务和笔记。见 `source.json`。在包含这些本地提交的仓库副本中复建，使用全新输出目录。保留原交付文件。

## 单独交付扩展

使用下列环境及第 2 步的 `combine.py` 生成插件。运行 `python -X utf8 reports/ops-1218-r33/extension.py`，只需 R32 插件历史校验副本。脚本核对 310 个文件、权限和资源，生成同名更新用 ZIP 和带更新助手的完整包。内层 ZIP 唯一顶层目录为 dist。运行同目录的 `verify-extension.py`，在独立配置内运行随包 CMD 两次并验证新版和备份。再运行 `node reports/ops-1218-r33/upgrade-joint.mjs --rollback 32` 和 `--renew --rollback 32`，核对 ID、回执、切换登录和回退。此流程不打开任何已安装的浏览器。

## 复建

1. 将本目录复制为新的 `reports/ops-1218-r33`。使用 Windows、PowerShell、Node 22、Python 3.14、已安装的服务依赖和 Playwright Core 1.65.1。保留 R32 的 `runtime.zip` 和本机 Chrome for Testing，来源散列见 `runtime.py`。以下命令均在仓库根目录调用，脚本路径均以 `reports/ops-1218-r33/` 开头。
2. 运行 `node tools/operations-progress.mjs 36abbce`。对照归档的 `source.json`，用文件中的完整运营提交、商品提交顺次作为参数运行 `combine.py`。脚本比较两份 Git 树和共同祖先，插件只在新目录构建。完成上方单独扩展的生成，再运行 `python -X utf8 reports/ops-1218-r33/runtime.py`。该脚本从整合树重新装入网站和共享模块，添加九站类目文件，主入口使用 18455。`check-branch.py` 在仓库同级导出另一份只用已提交内容的临时测试目录，需要保留与原包的相对位置。在该目录运行 `node --test --test-concurrency=1 --test-reporter=spec tests/*.test.mjs`。仅在核对路径后将本次新建的测试目录移回本次报告目录。
3. 设 `TK_TEST_CHROME` 为仓库 `reports/tooling/chrome-win64/chrome.exe` 的绝对路径，`TK_DH_ENTRY_SHOTS` 为本次报告目录的 `shots` 绝对路径。在 `combined` 运行 `node tests/duohong-live-desk-smoke.mjs`，并同样运行 `duohong-desk`、`duohong-model-save`、`duohong-orders`、`duohong-ui` 和 `platform-drawer` 对应的 `-smoke.mjs`。只用隔离模拟页面。第一组同时提供图解用的三张截图。
4. 回仓库根目录运行 `node reports/ops-1218-r33/practice/build.mjs` 和同目录 `check.mjs`。要求八组窗口尺寸及两张订单都通过。练习中使用本地模拟目录，在内存中保留各自状态，不加载多鸿链接。
5. 运行 `python -X utf8 reports/ops-1218-r33/release.py joint1`。在端口 18455 空闲时运行 `node reports/ops-1218-r33/verify.mjs joint1`、同目录 `verify-guide.mjs joint1`，对 `joint1/check/Xinggui/启动星轨.cmd` 连续两次传入 `--verify`。再次运行 `practice/check.mjs`，以报告中的 `joint1` 和 `joint1/check/Xinggui` 两个相对路径为参数，核对成品练习。
6. 在报告目录的独立副本上，加 `--portable` 可对含网页的离线包再跑升级。用 `release.py joint2` 单独复建，要求整包逐字节一致。仅复制模拟插件到临时目录，不接管既有配置。
7. `unpack.py joint1` 仅可解开此次交付的确切 ZIP，第二次逐文件核对后保留一份空白启动环境。复建时截图可能有细微差异。其他 ZIP 先重新验证并记录自身散列。

## 自动匹配和图库入口

在仓库根目录运行 `node reports/ops-1218-r33/drawer-check.mjs`。8 单模拟夹具打开自动匹配后，先确认图库与型号工具处于禁用状态。点「暂停」，等当前单结束，应能进图库，不写实际订单。

另验匹配结束后进入旧工具。只在本次 `combined/tests` 内把 `platform-drawer-smoke.mjs` 另存为 `platform-drawer-r33.mjs`。在仓库根目录执行 `git apply reports/ops-1218-r33/drawer-observe.patch`，按上面第 3 步的浏览器设置在 `combined` 中运行 `node tests/platform-drawer-r33.mjs`。原入口只等 20 秒。在 8 单旧版夹具中，新版逐单查目录耗时超过 40 秒。单独等待相应按钮可用后再点，不更改产品控制和原有断言。

## 用 R32 或 R31 生成同一份 R33 离线体验包

以 R32、两份指定的 R31 原始离线包和本次 R33 离线包为输入。用 Python 运行 `incremental/delta.py`、`incremental/build.py`，再用 Node 运行 `incremental/check.mjs`。仅在输入和输出散列吻合时交付。HTML 内嵌不同的字节、偏移和两端每块 4 MiB 的 SHA-256。浏览器逐块核对后才提供另存入口。原包只读。记录错误输入、停止、主题切换、三次实际下载的长度与整包校验。构建脚本与入口不是扩展的安装方式。
