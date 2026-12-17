# 运营中心 · 店铺最近同步和超过 30 天未更新

## Goal

按官网公开演示复核商品与指标时间、店铺统计与排序、两类提醒和站点范围，保留资金时间、健康读取失败和历史。

## Requirements

- 店铺管理和大盘按商品与指标成功时间的较新者统计。资金独立读数保留在明细。
- 核对整秒 30 天、缺值、失败、已搁置、列表排序和只读查询，并按原站展示三个时间。
- 不推断官网私服的写入策略，保留本地旧库和原有读取状态。

## Acceptance Criteria

- [x] 对照官网未登录公开演示及 v3.3.2 原包，确认日期边界和明细标签。
- [x] 本机模拟核对大盘提醒、店铺筛选、三类时间、只读查询、失败与跨页，验收深浅色和紧凑密度。
- [x] 同步 206 项执行记录、开发文档及 Git。

## Notes

已验 1,375 项离线、90 项专项、30 项网页验收和 206 行执行记录。92 部分实现，保留本人实际分类待核。核对 81 店顺序及资金样例的原有秒数。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
