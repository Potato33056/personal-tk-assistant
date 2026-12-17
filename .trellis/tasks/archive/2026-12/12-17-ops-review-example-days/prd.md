# 核对七店差评按日分布、回复和抽屉

## Goal

按官网健康与评价公开演示核对七店展示、跨日、待办和原字段保留。

## Requirements

- 对照公开访客最近 5 条、全部评价和未回复清单，按可见时间、星级和回复状态逐条核实。
- 延续星轨模拟内容、分店隔离、未同步和旧快照处理，不引入买家身份或外部资源。

## Acceptance Criteria

- [x] 针对 40 条演示逐条验证日期、星级、回复和跨日边界。
- [x] 核对待办六店 18 条与深浅色、窄屏、返回焦点和回归。
- [x] 更新专项进度、工作簿、验收和本地 Git，保留原账号统计边界待核。

## Notes

复核 40 条和原店重开、换店、跨页与刷新。30 项专项、1462 项离线和 45 项浏览器检查通过。账号跨日和留存待核。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
