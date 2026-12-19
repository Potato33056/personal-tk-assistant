# 核对发布记录、撤销与排期更新

## Goal

依据官网关于发布记录删除和账号断开的说明，检查 194、197、203、206。验证两个本机模拟窗口先后读取、删除、断开和取消。保留原有离线回执与历史范围，不接平台。

## Requirements

- 仅内置模拟店，保留原来的断开、历史和授权范围。
- 按官网第 4 节复核发布号、视频号和发布记录清理。

## Acceptance Criteria

- [x] 两窗删除或修改排期时，原读取不返回已失效的记录。
- [x] 断开时更新历史和排期中的账号显示，重连不能沿用旧取消操作。
- [x] 模拟回执与旧客户端测试通过，更新专项进度和开发文档。

## Notes

双窗口复现 2 项均修复。离线 39 项与浏览器 15 项通过。核对 206 项文档一致。未接平台。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
