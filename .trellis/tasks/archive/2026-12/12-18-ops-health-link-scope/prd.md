# 健康与评价的统计卡和明细范围

## Goal

按公开演示的严重分组、只看未回复、单店条件逐一比较，区分统计卡与行内详情，保留星轨现有明细和样表能力。

## Requirements

- 官网只读演示核实范围，账号、授权与原版导出不作推断。
- 不丢原有单店、跨店、未回复、搁置历史和待核对记录。
- 复用原组件和视觉规范。仅模拟店可按生效范围下载星轨样表。

## Acceptance Criteria

- [x] 复核官网严重分组 7 条到待处理 15 条、单店 1 条到临期 4 条，封店及未回复跳转。
- [x] 按确认的范围核对点击、返回、筛选、跨页、主题和下载条件。
- [x] 专项、离线与界面回归，更新 95 和 206 记录、开发交接。

## Notes

用户确认保留已生效的店铺筛选。六张卡与封店历史、单店、跨页样表均已核验。相关离线 94 项、浏览器 11 项、完整离线 1,514 项及隔离构建通过。官网演示导出仅有引导，原版文件待核。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
