# R34 完整扩展与运营中心配套服务

本次只读核过商品工作树，代码来源固定在 source.json。以本地整合分支 codex/operations-workbench-r34 和归档中的完整提交号复建，不切换原工作树，不打正式版本。输出只放全新目录。压缩包和本机样本不进版本库。

## 输入

- Windows x64、Node 22、Python 3.14、Git、已安装的运营服务依赖、Playwright Core 和仓库本机测试浏览器。
- 需保留 reports/ops-1218-r33 下的 runtime.zip、extension/TK-assistant-latest.zip、joint1/check/Xinggui/星轨插件 及已归档 R33 构建工具。仅复用核过散列的 Node 运行时、依赖和授权文件。服务和共享源码取自本次整合树。
- 将本目录复制到仓库 reports 下全新的一级目录。下列脚本都在仓库根目录通过该目录的相对路径运行。设置 TK_TEST_CHROME 为 reports/tooling/chrome-win64/chrome.exe 的绝对路径。Windows 上以 UTF-8 运行 Python。

## 复建

1. 运行 Python 的 source.py。核对双亲、重叠文件和 R33 差异。生成临时 combined 目录和 addon.zip。版本号只写在临时源码中。
2. 运行 extension.py，随后运行生成的 verify-extension.py 和 Node 的 upgrade-joint.mjs --rollback 33。助手只接受测试时新生成的安装副本。
3. 运行 service.py，再运行 bundle.py。脚本逐项检查独立服务与合包文件。初版只纳入服务直接使用的共享文件，解压后缺少健康组件。最终版按相对引用递归收集并额外用随包 Node 导入服务与模拟入口。
4. 运行 Node 的 verify-kit.mjs，在解压副本上测试两个 CMD。使用本机 18456 和 18457，测试前两端口应空闲。测试只把临时扩展的可选回环权限预授给独立测试配置，原始扩展权限已与 R33 逐项对照。两套本机入口分别验证登录、概览和 10 个页面。退出后不要分发启动过的目录。
5. run_offline.py 从整合提交导出临时同级测试副本，使用离线基准相对路径。核对路径后把本次临时副本移回报告目录。另在 combined 运行 Node 的 tests/page-integration-smoke.mjs --own-check、tests/duohong-live-desk-smoke.mjs 和 tests/duohong-desk-smoke.mjs。

交付见 notes/operations-portable-kit.md 的 r34 段。数据、首次设置的口令、截图和真实浏览器配置均不作为打包输入。
