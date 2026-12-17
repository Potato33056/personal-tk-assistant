# 对照演示的违规建议与申诉原值

## Goal

对应一期 50、72、88、93 和增补 125、126、172。逐条核对可见的 42 个示例，修正审核中与可再次提交的区别，保留旧任务。

## Requirements

- 核对原包字段和官网游客详情，按已见的类别和状态分开呈现处理建议与官方文字。
- 保留原始可申诉标记、时间与申诉中提示。未核实的对象、代码和未知状态不推断。
- 沿用既有隔离和隐私边界，使用模拟数据验收。

## Acceptance Criteria

- [x] 逐行验证 42 条公开演示的分组、提示状态和对象类型。
- [x] 验证已有违规时间和待办范围、商品补查、深浅色、窄屏、键盘及网页操作。
- [x] 更新执行记录、可筛选工作簿与验收文档并本地提交。

## Notes

第六十六批见 ops-violation-advice。1,440 项离线、36 项网页、9 项双配置建议与商品联测通过。真实补查清单待核。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
