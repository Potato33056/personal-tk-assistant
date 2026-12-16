# 忽略回执、重试和授权变更

## Goal

复验第 45、79、80、83、90、94 项。仅本机模拟，保留比特 R5。

## Requirements

- 保留混选的全部授权范围和原有筛选。超时、断连、回执不明时保留选择，核对之前避免对同一批店重复写入。
- 保证服务端对未识别站点、已撤销授权、会话变化及重复消息不产生部分写入。
- 只检查模拟解绑及现有退出逻辑。未核实真实重绑、授权期限或历史规则前，不开放普通服务解绑。

## Acceptance Criteria

- [x] 对比原包和公开说明，补齐丢失回执、选店交叉、刷新失败、重新读取和切换会话用例。
- [x] 验收多站操作、拒绝部分写入、普通服务禁用解绑及模拟解绑撤权，保留旧记录。
- [x] 复验浅色、深色及多种尺寸，更新本地开发文档和总表。

## Notes

见 notes/ui-acceptance-checklist.md#ops-ignore-verification。1346 项通过。两种视图恢复丢失回执后均不重写，10 项并发和历史检查通过。普通服务的正式解绑仍未开放。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
