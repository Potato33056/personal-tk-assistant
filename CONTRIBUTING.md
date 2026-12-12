# 开发与发布

以 [AGENTS.md](AGENTS.md) 为维护约定，以 [README.md](README.md) 为使用入口。先查 `notes/` 中对应业务的源码位置、模拟验收和待核对事项。原版参考材料由维护者在本地提供。

## 提交与评审

- `main` 用于可构建版本。功能分支可用 `codex/<简短英文描述>`，每个变更说明所影响的页面和功能。
- 提交前运行 `npm run build` 和 `npm test`。涉及页面联动时再运行浏览器模拟。业务改动在对应笔记中记录原版证据、实际改动和未完成项。
- PR 说明版本、改动、验证结果和实际店铺验收状态。截图、日志和请求示例使用模拟数据或先脱敏。

## 测试环境

- Node.js 22 或以上可运行构建和离线测试。GitHub Actions 使用 Node.js 24。
- 如需直接核对 v3.2.2 原模块，把已获授权的参考目录放在项目旁边，目录名 `tk-aurora-analysis`。也可用 `TK_AURORA_SOURCE_DIR` 指定路径。常规测试独立运行，缺少参考目录时仅跳过直接依赖其文件的检查。
- 浏览器模拟需 Playwright Core 和 Chrome for Testing。可使用本地已安装模块，或在项目内运行 `npm install --no-save --package-lock=false playwright-core`。使用 `TK_PLAYWRIGHT_MODULE` 可指定已有的模块入口。用 `TK_TEST_CHROME` 指向测试浏览器的可执行文件，再运行 `npm run test:browser`。Windows 环境下也可复用 `reports/tooling/chrome-win64/chrome.exe`。
- 测试使用独立浏览器配置与商家模拟响应。报告生成于 `reports/`。

### 用子单原图复算材质排名

在本机准备 JSON 数组，每条包含匿名标识、该子单的原始图片路径和广墨图册中的完整材质名称。例如 `[{"id":"样本01","image":"originals/01.jpg","expected":"翻盖卡包壳"}]`。相对图片路径以清单所在目录为准。在多鸿保存页用订单号、SKU 和已有生产编码核实原图与正确项后再制作清单，私有清单和原图保存在仓库外或 `reports/` 内。

运行 `node tools/rank-material-photos.mjs <清单.json> dist`。对比版本时，同一清单再运行一次，把 `dist` 换成旧版解包后的扩展目录。工具使用测试 Chrome 在本机运行指定版本的录单模块和图册，输出正确项的全库名次、界面前六项及是否自动填入。正确标签只用于排序后的比对。

## 发布

单独交付采集测试版时，从待提交的 Git 文件构建并将 ZIP 放在独立目录，保留仓库根目录的正式包。随包复制 `tools/extension-update.ps1` 和 `更新助手.cmd`。本次仅在随包的 CMD 中将 `-Mode Update %*` 换成 `-Mode Update -Reset -ConfigPath "%LOCALAPPDATA%\PersonalTkAssistant\Test-0.2.117.json"`，避免沿用日常更新路径。测试版只推开发分支，不创建正式标签或 Release。版本、包校验值、升级结果和实测清单见[采集测试版交接](notes/0.2.106-workbench-refactor-handoff.md#0117-test)。

### 正式发布

在 `package.json`、`src/manifest.json` 和 `src/app.js` 中同步版本号，在 [版本记录](CHANGELOG.md) 和对应业务笔记记录发布内容。构建和测试通过后创建版本标签，例如 `v0.2.19`。Windows 上双击 `发布更新.cmd` 生成更新包。维护者可在该版本的 GitHub Release 附上更新包，便于远程电脑下载。仓库只跟踪可维护的源文件和文档。
