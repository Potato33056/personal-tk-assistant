# 按编号列出运营中心未结事项

## Goal

从 206 项总表提取未结的每一项，标出当前状态、本机已经做到哪里、还需要什么，核对分组无遗漏。

## Requirements

- 逐项编号和名称取自两张进度表。不得更换编号、改变完成口径，或用模拟结果替代原始依据。
- 提供用户可直接阅读的独立清单，保留全部明细和七类分组。

## Acceptance Criteria

- [x] 64 个编号无重无漏，含部分实现 38、待验证 12、缺依据 13、尚未实现 1。
- [x] 对照进度表与核验记录验证行项。保留原本的 206 项总表。

## Notes

新增 notes/operations-open.md。工具复用两表和未结说明，生成和复查均校验编号，增补的进度测试检查每行进度、名称、核验内容和跳转。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
