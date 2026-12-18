# R30 运营中心与商品工作台测试包构建记录

只从新目录复验，不覆盖原交付件。此处保留脚本，不含商家数据、第三方运行时、压缩包或用户浏览器配置。业务说明见 `notes/operations-integrated-kit.md`。

## 输入

| 内容 | 本次输入 |
| --- | --- |
| 运营分支 | `2f35fe932773ef85bfe305223f182cb109559ac6` |
| 商品工作台分支 | `5075e9f6e5566faed4796a714dc854457835d6dd` |
| 共同祖先 | `782614e` |
| 临时合并树 | `d2fb69a75d8a50fd769a8537437252433d626706` |
| 本机服务 | 本次归档提交的 `operations-service` 下 server.mjs、web-products.js、preview-integrated.mjs、preview-catalog.mjs |
| R29 完整测试包 | `reports/ops-1218-r29/星轨-0.2.118.29-运营中心测试-更新整包.zip`，SHA-256 为 `fddad6c5ce00a5dc4e0d6b517ffdc2d941b37b84c1eb661fa701ae450dc6116d` |
| 构建环境 | Windows x64、Python 3.14.10、zlib-ng 1.3.1、Git 及项目 Node 工具。原始 R29 的构建和复验目录见同日 12-18-ops-r29-preview。 |

## 复现

1. 在带有两份提交的仓库中使用本次归档的服务文件。只复制本目录脚本到全新 `reports/ops-1218-integrated`。如果同名目录在用，请使用同层的其他空目录复现前两步。快捷体验依赖固定的目录结构。不要把实际交付目录移走。
2. 在新目录运行 `python -X utf8 combine.py`，再运行 `python -X utf8 release.py joint1`。合并树、路径集合和文件内容任一不符就停止。版本替换、构建、压缩和解压只在 reports 内执行。重现原始文件时间和两份预览源文件最后的空行，校验 936 个解压文件和两处各 310 个插件文件。
3. 测试环境需有仓库既有的 Playwright Core 和 Chrome for Testing。确认端口 18450 空闲，运行 `node verify.mjs joint1`。仅对本次解压副本执行。已有测试库用 `--retry`，禁止指向用户目录。快捷体验在约定的空目录用 `python -X utf8 quick-prepare.py` 准备，运行 `joint1\双击体验星轨.cmd --verify` 在独立验收库检查，不占用体验库。
4. 升级检查依赖 R29 归档生成的 `old-6`、`old-7`、`old-28` 隔离副本和依赖。将该次解压件 `preview/operations-service/node_modules` 复制到新 `combined/operations-service`。在本目录执行 `node upgrade-joint.mjs --rollback 29 6` 及 `node upgrade-joint.mjs --renew --rollback 29 28 7`。所有更新目标都是新建的临时副本。禁止对比特 R5、原有 dist、真实商家或原浏览器执行。

## 输出

- `星轨-0.2.118.30-运营中心与商品工作台-整合测试包.zip` 共 211712333 字节。SHA-256 为 `48088d8ba117d305f7417ff05b6c14e1418beffb04bcd93fc82bd3c2baf4a7f1`。
- `Xinggui/程序/TK-assistant-latest.zip` 的 SHA-256 为 `80524934a25e82c84474b1c166ad76e1d01bec3543b208ccf5ee62bd18984915`。其内容与可手动加载的目录一致。
- 交付用原始 ZIP。归档保留验证脚本和结论。不要分发已运行过的目录、数据库、浏览器配置或测试日志。
