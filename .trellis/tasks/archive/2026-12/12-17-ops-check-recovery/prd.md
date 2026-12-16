# 运营中心 · 第 166 项待核对检测记录和批量恢复

## Goal

复核极光 v3.3.2 已有检测任务的批量回读、停止条件及跨店和跨账号隔离。只核对已存在的标识，不接入付费入口。

## Requirements

- 复查原包 dJBLt、iGfHI 与 91Cfn 的只读回执。只按已有请求标识核对，禁止自动新建、重发或清理旧任务。
- 核对相同商品、更换图文、切换账号及站点、主动停止和明确失败。沿用上轮范围及独立的同款风险标记。
- 只用临时样本。保留真实入口禁用，更新进度、文档和 Git。

## Acceptance Criteria

- [x] 复验三路读取上限、相同任务去重、已确认和待核对结果、授权与配额错误。
- [x] 复验账号、页面或商品变化时不沿用迟到结果，旧任务仍待核对。
- [x] 复验商品管理筛选、范围、深浅色和离线测试，更新 206 项总表。

## Notes

见 notes/ui-acceptance-checklist.md#ops-check-recovery。28 项专项、1357 项离线及两色商品界面通过。6 件模拟回执只复查未确认的 3 件。未连接实际检测、授权或计费。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
