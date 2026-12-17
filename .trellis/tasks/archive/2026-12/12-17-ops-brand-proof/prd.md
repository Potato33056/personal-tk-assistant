# 区分品牌词的适用范围和判罚样本国家

## Goal

对应 163、164、172、173。对照极光公开演示和已知命中样本，保留三类同款规则。复核状态、检索和来源，调整判罚详情与模拟记录，不扩大同步范围。

## Requirements

- 复核未违规及已违规两组、在架及下架列表、商品搜索、五件品牌词命中的来源和未同步单。
- 保留已核对的三类同款候选，公开演示与更新说明有冲突时分开记录。
- 按品牌词范围和样本国家分别显示，未知字段保留缺值。保留现有商品关联、违规跳转和主图对比。

## Acceptance Criteria

- [x] 十六件风险样本逐行核对。全局、分国、范围不明或冲突、纯工单、判罚加来源与未同步状态均通过。
- [x] 检查深浅色、窄屏、键盘与关闭回焦，离线和本机模拟回归通过。
- [x] 更新 206 项、交接与本地 Git。

## Notes

商品、模拟服务、只读工具 47 项和网页两轮通过。公开样本和公告范围分开，见 ops-brand-proof。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
