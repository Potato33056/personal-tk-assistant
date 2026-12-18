# R29 两台实体电脑的模拟验收

这里仅归档联测脚本。配对资料、密钥、证书、电脑地址、浏览器配置、数据、安装包、运行日志均不入库。本目录不能直接启动服务。

- 先按同日 R29 本机包归档校验原始文件，在全新的 reports/ops-1218-r29 下放置独立解压副本和 pair-r29 临时运行目录。把此目录的脚本复制到其下的 lan 目录。
- build-host.mjs 和 compose.mjs 只在临时副本生成测试入口。模拟商家响应由浏览器拦截，模拟站点只经本机回环访问临时服务。预验使用 preflight.mjs 和回环密钥。check 不占用实际联测通道。
- reach.mjs 只供已明确约定的两个局域网地址短时检查联通。正式双机模拟需两机用户确认，在临时目录运行 tls.ps1 新建临时证书，按 package.py 打包并由用户在对端手工输入联测码。gateway.mjs 对来源、配对、路径和请求范围逐一检查。禁止携带原来的密钥、数据库或旧会话复验。
- home.mjs 和 peer.mjs 通过事件确认各轮状态。先收集 short_pass，再分别观察 six_hours、before_due 和 observed_at_due。verify-primary-ui.mjs 在临时配置只比较模拟快照，恢复本轮忽略范围。最终由 finish.flag 或到期关闭网关。
- 第 44、45、87 项只依赖第一轮和界面证据，自然计时另记。结论见 notes/operations-same-account-handoff.md 的 ops-two-hosts。
