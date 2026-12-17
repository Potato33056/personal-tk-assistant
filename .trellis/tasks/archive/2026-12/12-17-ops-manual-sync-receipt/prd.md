# 核对手动同步回执、条数和失败提示

## Goal

复查 40、44、61、65、94。对照极光 3.3.2，确保只有有效回执显示成功，失联不误判，保留原任务和刷新入口。

## Requirements

- 手动同步须有明确保存回执才能显示成功，区分完整空列表、不完整列表及未知结果。
- 绑定和首轮同步分别确认，批次中断不冒充成功，不自动重发。
- 仅做离线和模拟店复验，记录原版差异与计时边界。

## Acceptance Criteria

- [x] 验证成功、忽略、关闭、未绑定、回包异常、失联和分批中断。
- [x] 复验健康面板与原有同步时钟，不动原有待核对任务。
- [x] 更新原表和工作簿、专项与本地 Git。

## Notes

5 组问题复现后通过。86 项定向、1,471 项离线、47 张截图与 13 份下载。旧时钟及原任务保留，实体跨机待验。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
