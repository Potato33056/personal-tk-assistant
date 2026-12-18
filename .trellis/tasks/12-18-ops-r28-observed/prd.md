# R28 解压件实时计时复验

## Goal

**2026-12-18 暂缓。** 用户将全部长测移至最终验收，原定时与专用服务已停止。旧构建已有同机四档重试、限流、徽标和健康开关 6 小时记录。其余 15 小时与商品 20 小时时点没有跑完。最终验收以届时交付候选版本为准，保留 R28 的历史结果。

以下保留本轮原计划。

独立核对 R28 的一小时限流和徽标、登录后的 6 小时与 15 小时、分项 5 至 60 分钟、15 小时和商品 20 小时，不与之前构建合并计为通过。

## Requirements

- 使用 R28 整包的逐文件核对副本，仅运行本机隔离模拟店。
- 按浏览器和服务记录确认结果，保存升级及旧任务核对结论。
- 不修改系统时间，不使用比特、广州或真实店铺。

## Acceptance Criteria

- [ ] 实测一小时等待与到期，区分同店刷新、另一登录和普通限流，以及商品风险徽标。
- [ ] 按真实时间复核分项退避、账号退出重登后原期限、15 小时同步和商品 20 小时。
- [ ] 归档时间、构建、证据路径和未验证边界。

## Notes

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
