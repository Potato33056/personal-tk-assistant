# 0.2.118.31 双分支离线体验构建

本目录只归档源脚本和来源清单。程序、演练数据、浏览器、截图、日志和 ZIP 留在忽略目录。本地 Git 需具备 `source.json` 中的两份提交及对照用的 `codex/operations-workbench-r31`。请从仓库根目录运行，使用一个干净副本的 `reports/ops-1218-r31`。将本目录脚本复制到那里。不要改写已交付的目录。

1. 按 R30 归档取得未启动的原始 R30 ZIP。`runtime.py` 核对其散列、Chrome for Testing 的散列及 Playwright Core 版本。需要本地的 `operations-service/node_modules` 和 `node_modules/playwright-core`。使用 Windows x64，Python 3.14，Node 与 PowerShell。依赖应和构建时一致。
2. `node tools/operations-progress.mjs f631cfc` 生成交付时专项页。运行 `python -X utf8 reports/ops-1218-r31/runtime.py`，再运行 `python -X utf8 reports/ops-1218-r31/combine.py f631cfc47bd66d51a5b1eb079040e7ce70d91f39 522921ab8480f25b4da9669639918c8a5da67d5e`。核对 `source.json`。脚本拒绝交叉覆盖。`combined/dist` 仅在隔离目录生成。
3. 将 `TK_TEST_CHROME` 设为仓库 `reports/tooling/chrome-win64/chrome.exe` 的绝对路径，`TK_DH_ENTRY_SHOTS` 设为 `reports/ops-1218-r31/shots` 的绝对路径。进入 `reports/ops-1218-r31/combined` 依次执行 `node tests/duohong-live-desk-smoke.mjs`、`duohong-desk-smoke.mjs`、`duohong-model-save-smoke.mjs`、`duohong-orders-smoke.mjs`、`duohong-ui-smoke.mjs` 和 `platform-drawer-smoke.mjs`。后五个也使用 `node tests/` 前缀。仅用本机模拟页面。图解所需 3 张截图取自第一项。
4. 回到仓库根目录，运行 `python -X utf8 reports/ops-1218-r31/release.py joint1`。核对外层清单、内层插件、更新包与解压目录。`verify.mjs joint1` 检查单独网页、二次启动、跨页导出和未授权写入。`verify-guide.mjs joint1` 用包内浏览器验图解。两个脚本均用 Node 从 `reports/ops-1218-r31` 路径调用。在 `joint1/check/Xinggui` 调用两遍 `启动星轨.cmd --verify`，回环 18451 必须空闲。只在检查副本运行。
5. `node reports/ops-1218-r31/upgrade-joint.mjs --rollback 30 29` 和 `node reports/ops-1218-r31/upgrade-joint.mjs --renew --rollback 30` 依赖 R29 旧包检查目录和 R30 的 repeat1 检查副本。脚本仅在自己的临时目录使用更新助手，沿用原插件 ID，比较回退及重升状态。
6. `python -X utf8 reports/ops-1218-r31/check-branch.py` 在仓库同级的独立临时目录导出原始 Git 树并补齐商品机会 54 类公开样本。进入脚本输出的目录运行 `node --test --test-concurrency=1 --test-reporter=spec tests/*.test.mjs`。需保留 `tk-aurora-analysis` 和 `tk-aurora-3.3.2-audit/recovered` 的相对位置。该目录不含 Git 工作区。测试结束再移回忽略目录。
7. `unpack.py joint1` 只接受本次实际交付的 SHA-256，验证逐文件一致后生成一份无本机数据和导出的直接体验副本。另行复建时截图可能不同，需重新核对生成物，不把本次散列用作其他构建的签名。

交付记录见 `notes/operations-portable-kit.md` 和 `notes/ui-acceptance-checklist.md` 的 `ops-r31-portable`。本次不会向 GitHub、广州或正式安装发布。
