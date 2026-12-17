# 店铺管理主列和标签筛选

## Goal

复核官网店铺管理主表、ACCU 展示、状态标签、国家筛选和输入草稿。保留星轨原有成长和同步核对列以及原授权范围。

## Requirements

- 官网已核的八个主列同序展示，保留旧字段、筛选、备注、授权站点和读取提醒。
- 核对状态、国家、在用与搁置、排序和草稿，未核实的地区及 ACCU 规则不扩展至本人账号。
- 沿用星轨表格与主题规范，额外字段在原表按需显示，不新增业务动作。

## Acceptance Criteria

- [x] 官网只读实查与 v3.3.2 的身份字段分开记录。
- [x] 浅深色、标准与紧凑、窄屏、筛选与键盘、原有入口回归。
- [x] 更新 206 项执行进度、交接与本地 Git，保留未核项。

## Notes

公开演示核对八列、评分与筛选，登录模拟复查跨站、授权、状态和明细。离线 1454，网页 44，双站与三张样表通过，206 行核对一致。实际 ACCU 和地区授权另待核。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
