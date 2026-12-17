# R15 解压副本复验

用 R15 构建时的本地仓库和已解压的验收件。先照 [R15 构建与验收](../../12-17-ops-local-r15/prd.md)核对校验值。需要 `reports/ops-1217-r15/check/Xinggui-R15`、`check/manual/dist` 与 `check/old-6` 至 `check/old-14` 中各一份核对过的回退备份。仅使用独立测试副本。不要把脚本指向现有安装或用户配置。

1. 把本目录两个脚本复制到 `reports/ops-1216-paired`。从仓库根目录运行 `node reports/ops-1216-paired/r15-stage-paired.mjs`。它复制原包服务、依赖、扩展和测试入口，核对 296 个扩展文件、585 个服务文件及共享资源。记下输出的 `pair-r15-xxxxxx` 目录名。各次执行均创建新目录。
2. 运行 `node reports/ops-1216-paired/r15-upgrade-state.mjs pair-r15-xxxxxx 6 7 8 9 10 11 12 13 14`，将示例目录名替换成上一步输出。各版使用不同临时安装和全新 Chrome for Testing 配置。在原路径运行更新助手后重开相同配置，核对扩展 ID、账号地址与用户名、空密码、主题、密度、健康开关与同步时间、旧任务和同号异站的待核对记录。
3. R7～R14 用旧插件的商品同步模块向 R15 本机测试服务上传一轮。提交成功后模拟答复丢失，服务重启后沿用原设备凭据。新版仅核对一次既有回执，随后重开不再上传。运行 `node reports/ops-1216-paired/r15-upgrade-state.mjs pair-r15-xxxxxx --renew 7 14` 另验退出重登。新凭据读取旧回执应返回 409，旧记录保留。R6 没有该商品模块。
4. 从仓库根目录设置 `TK_TEST_CHROME` 指向独立 Chrome for Testing。用 `reports/ops-1217-r15/check/Xinggui-R15/preview/node/node.exe` 执行 `reports/ops-1216-paired/pair-r15-xxxxxx/operations-service` 下的测试脚本。`acceptance-natural.mjs` 默认核对双配置，`--five` 验五配置并发，`--natural` 等候 6 小时与 15 小时。后两个参数分开执行。
5. `acceptance-commerce.mjs` 默认核对网页和商品，`--partial` 复验部分读取失败，`--markers` 复验标记冲突和撤销。`--limits --natural` 和 `--badges --natural` 分别验证两类限流与徽标。`--natural --metrics-only` 在满 15 小时七组复读和去重后结束。单独传 `--natural` 继续等满 20 小时。`acceptance-product-preflight.mjs` 单独验 60 秒预检。长测试不改变时钟。
6. 带数据升级使用未改动的扩展和模拟通信函数，业务代码走真实扩展存储与本机临时服务。自然计时在独立副本加载隔离用的通信适配和本机地址权限。没有验证首次授权弹窗、第三方账号、真实商家、网络部署或实体跨机。不要提交临时浏览器配置、登录凭据、明细库或压缩包。
