# 运营中心 · R17 独立更新整包与老版本保留

## Goal

打包 R16 以来已复核的本机模拟改动，保留插件标识、待核对记录和 206 项前后比较。

## Requirements

- 仅从已提交源码打包。保留 R5、R6 至 R16、旧插件目录、旧联测和正式包。
- 进度页增加 R16 比较，保留 09:34 至 R8 逐项说明与 206 项核对表。

## Acceptance Criteria

- [x] 本机整包从压缩文件重解检查、模拟服务和插件回归。
- [x] 逐个验证 R6 至 R16 隔离副本、备份和旧操作回执，复验跨会话。
- [x] 记录包名、文件校验、来源与验收，明确未接部分。

## Notes

R17 基于 c40afbf。整包重解、1,401 项离线、42 项配套、50 条同机联测与 R6 至 R16 升级核对通过。见 notes/ui-acceptance-checklist.md#ops-r17-local。两个自然时间场景单独跟进。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
