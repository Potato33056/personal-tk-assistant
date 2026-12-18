# R31 临时启动环境补充入口

在仓库根目录操作。用独立的干净构建副本，将本目录的脚本复制到 `reports/ops-1218-nav`。输入为 `reports/ops-1218-r31/joint1` 内原始 R31 ZIP，原 SHA-256 见 `reproduce.py`。不在使用中的交付目录复建。只在临时配置中演练。

- `python -X utf8 reports/ops-1218-nav/reproduce.py` 取交付包的启动环境，仅把演练端口从 18451 改成 18452，避免占用实际体验窗口。运行 `lab/Xinggui/程序/preview/node/node.exe`，传入 `lab/Xinggui/程序/before.mjs --verify`，复核原侧栏跳到个人中心。
- 运行同目录 `revise.py`。比照上一行对 `after.mjs` 验两次。除通用启动验收，还检查 /tk、/tk/products、个人中心地址、密码空白、无新增授权、无插件会话，网页退出后回到访客页。
- `package.py patch` 在「交付」生成仅两个全新文件的补充 ZIP。运行 `lab/Xinggui/启动星轨（工作台直达）.cmd --verify`。`package.py full` 重建单入口整包，原版 1,366 个文件中只改 `程序/quick.mjs` 和 `使用说明.txt`。更新包和插件目录不变。
- `verify-zip.py` 逐文件核对修订整包，单独解压供验收，检查副本再次使用 18452。两次执行 `recheck/Xinggui/启动星轨.cmd --verify`。`package.py try` 仅可为另备的原始 `直接体验/Xinggui` 副本追加两个文件，已有文件时拒绝覆盖。无需为正式安装、普通测试扩展或比特 R5 运行。
- 登录地址预置只出现在本机模拟网页已经正常登录之后。它不替代插件登录或授权。独立插件和服务仍为 0.2.118.31。实际交付记录见 `notes/operations-portable-kit.md`。
