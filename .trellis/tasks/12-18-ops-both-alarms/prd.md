# 双机独立到期及身份切换实测

## Goal

**2026-12-18 暂缓。** 用户将全部长测移至最终验收，原定时与专用服务已停止。本机排练与独立包三站启动通过。另一台显示 00，截图缺 XG32-clock，主机未收到成功配对。41 没有双机独立到期结论。最终验收优先使用独立目录，重新生成配对材料和对应包。easy 目录的散列仅对应这次封装。

以下保留本轮原计划。

两台实体电脑同时运行同一模拟账号，分别覆盖关页到时、身份变化保护和恢复，不以观察另一端的结果代替本机触发。

## Requirements

- 保留原 XG29、已开始的补验和 R32 体验。用户确认两台设备可另开 15 小时验证。
- 仅使用隔离模拟店，禁止改时间和网络配置。按原包的定时器和星轨既有保护复验。

## Acceptance Criteria

- [ ] 同一账号两台设备各两个配置，同授权跨站保留各自起点。
- [ ] 两台分别覆盖关页、身份切换、恢复、重复重开。确认没有提前或重复写入。
- [ ] 记录实际时钟、双机结果与证据边界。关闭专用服务，归档不含配对资料。

## Notes

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
