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

## 发布

在 `package.json`、`src/manifest.json` 和 `src/app.js` 中同步版本号，在 [版本记录](CHANGELOG.md) 和对应业务笔记记录发布内容。构建和测试通过后创建版本标签，例如 `v0.2.19`。Windows 上双击 `发布更新.cmd` 生成更新包。维护者可在该版本的 GitHub Release 附上更新包，便于远程电脑下载。仓库只跟踪可维护的源文件和文档。
