# R29 同一局域网双实体机验收

## Goal

在两台电脑使用独立的临时配置和模拟店验证登录、同步、计时、缓存、忽略及分项结果。隔离 R5 和广州。

## Requirements

- 只用 R29 解压件、全新配置与独立模拟库。服务监听和浏览器测试隔离。禁止真店、原有配置、比特 R5 和广州。
- 局域网仅指定的两台电脑，验证对端身份。禁止远程命令、任意 URL 转发或系统级网络与信任变更。保留脱敏的检查记录。
- 本机模拟、两台电脑和自然计时分别记载。未实际发生的检查不算通过。

## Acceptance Criteria

- [x] 仅在本机回环上预验，验证空库和真实浏览器登录、绑定及关闭标签后的 900 分钟定时。
- [x] 核对第二台的模拟环境、来源和同一账号交互，按原编号分别记录结果及待验项。
- [x] 保留 R5、广州、原有数据和正式包。没有真实商家请求，不改系统证书、代理或浏览器配置。

## Notes

R29 两台独立电脑通过首轮，主机 R30 补验。44、45、87 转为完成。900 分钟计划已注册，6 小时和 15 小时触发待自然到期另记。只归档源码和脱敏结论。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
