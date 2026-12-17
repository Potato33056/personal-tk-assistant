# 违规记录按店名、备注和店号搜索

## Goal

关联 93、115、117、125、126。对照官网公开演示的搜索结果，保留旧条件和样表导出范围。

## Requirements

- 核对原名、备注、卖家号、工单号、商品号、类型、原因、建议与国家等字段是否参与搜索。
- 在原有筛选和已选站点内查找，保留多个站点、未知字段与同号隔离。模拟店样表跟随生效条件。
- 验证浅色深色、搜索框、回车提交、重置与下载。

## Acceptance Criteria

- [x] 公开演示只读实测各关键词，未证字段不加入。
- [x] 同号跨站和备注、原名变化的过滤、样表下载与无匹配分支通过。
- [x] 更新 206 项记录和本地 Git。

## Notes

离线 1,441 项、网页 37 项、下载 5 项通过。见 ops-violation-shop-search。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
