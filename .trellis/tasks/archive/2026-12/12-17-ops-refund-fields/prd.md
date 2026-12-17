# 退款字段范围与资金读取隔离

## Goal

对照极光 v3.3.2 的退款读取器和已核官网，检查单号、金额、时间的同一组 60 个标量边界及历史明细。

## Requirements

- 对照原包一层展开范围、长度、重复、候选单号和显示字段。保留星轨旧任务与现有退款字段范围。
- 仅模拟数据，历史存储不改写。只读列表及明细继续隔离敏感原文、其他站点、未知账号和买家字段。
- 保留保证金余额、冻结、提取标记、在途及原有样表，不推断私服留存与其他单号。

## Acceptance Criteria

- [x] 离线运行原包读取器比对 59、60、61 项和冲突，验证异常时不替换旧记录。
- [x] 模拟服务核对摘要、详情、回款、前端和样表范围，复核原有测试。
- [x] 更新 133 等关联项、执行进度、开发文档与本地 Git。

## Notes

原包模拟对照、旧库和店铺授权相关 94 项、样表 6 项及菜单 17 项通过。全量离线 1,476 项无跳过。恢复旧式币种和余额明细，保持原存档，未修改 R25 或外部环境。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
