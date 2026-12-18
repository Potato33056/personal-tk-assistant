# 复核 R29 双机六小时健康开关缓存及定时基线

## Goal

**2026-12-18 暂缓。** 用户将全部长测移至最终验收，原定时与专用服务已停止。两台完成 R29 首轮，已有四个配置的 900 分钟记录。未等到两台各自满 6 小时和主机 15 小时到期。原模拟库已退出，后续用交付候选版本独立验证。

以下保留本轮原计划。

按同一模拟账号核对主机与第二台实体电脑上各自满六小时的查询记录，分开登记十五小时到期需继续观察的项目。

## Requirements

- 沿用两台电脑的现有 R29 隔离模拟，不变更配对、不重启或改动运行中的配置和服务。
- 按两边各自的时钟判断是否到达缓存期限。汇总只用相对时间和匿名事件，不读取用户资料或配对材料。

## Acceptance Criteria

- [ ] 区分两台设备的首次检查、提前重开、开关变化和各自满六小时后的结果。
- [ ] 主机两站和对端两站核对定时数据，检查没有提前的店铺健康提交。保留所有未验证边界。
- [ ] 按实际结果更新 43、开发文档和 206 表，未到十五小时的行为单独列出。

## Notes

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
