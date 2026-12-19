# 保留模拟词库的审核说明和分国证据

## Goal

复查第 164、169、170、173 项的本机词库，区分未给范围和明确全局。

## Requirements

- 只使用官网已核实的状态、判罚国家和本机既有模拟值。禁止根据判罚国家反推词库范围。
- 保留旧库，个人词和全局审核权限不变。

## Acceptance Criteria

- [x] 核对已登录模拟词库与演示词库的审核说明、品牌判罚国家和实际生效范围。
- [x] 国家字段缺失不遮蔽分国词。保留原有明确全局标记、已忽略记录和独立处罚信息。
- [x] 补验旧库升级、层级权限、跨站点、演示及本机商品列表。保留原站审核、撤回和品牌提取待核。

## Notes

本机模拟和内存数据库 48 项检查通过。原站全局词审核、撤回、自动提取和云比对仍待核，不操作原账号。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
