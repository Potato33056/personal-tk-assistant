# 运营中心 13 项原版依据与云榜、模板导出范围

## Goal

核对原版和官网能确认的范围，给 13 项缺证事项分别列出可复查的依据。按入口区分云榜和独立模板，保持业务逻辑及授权不变。

## Requirements

- 以极光 v3.3.2 原包与公开官网为依据，区分原插件、官网说明和星轨本机模拟结果。原站资料不足时列出缺口。
- 只读离线核对和本机模拟。保留正式导出禁用状态，不查询云榜、不消耗额度、不访问真店或改变账号状态。
- 不改比特 R5、广州服务、商品工作台分支、正式包和两处原有 dist。

## Acceptance Criteria

- [x] 按原编号列全 13 项，逐条写明已知依据和还需验证的事实。
- [x] 用模拟输入分开核对 v3.3.2 的本地 CSV、四个模板和云端销量榜入口，不保存原包代码或访问第三方。
- [x] 核对总表、一期、增补、工作簿和未结清单，保留待验证与用户原有记录。

## Notes

三项原包离线核对与进度测试通过。工作簿复核 206 行、公式、筛选和七个修改单元格。见 notes/operations-original-evidence.md。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
