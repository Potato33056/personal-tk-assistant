# 运营中心 · 模拟直发、草稿与发布记录

## Goal

按官网授权说明核对主动确认、任务号与视频号、断开和单条删除。只在回环模拟页验收。

## Requirements

- 直发和草稿分别明确确认。本机保留状态、模拟发布号和最少的选项。不得连接 TikTok、保留视频、用户标题、文件名或虚构远端成功。
- 同一操作只写一次，失联先核对，断开不清历史，不误删正在处理的旧任务。单条记录的删除与排期、视频和广告权限隔离。

## Acceptance Criteria

- [x] 覆盖独立模拟发布、发布与广告组合、未登录、插件通道及普通服务。
- [x] 核对主动确认、取消、草稿和直发、来源 AI 标记、账号失效、未知回执、删除单条、重开与既有挂车入口。
- [x] 离线与网页回归、UI 核对、专项表和开发文档更新。

## Notes

仅用模拟店和本机服务。发布相关专项 27 项、发布网页 15 项、广告网页 31 项、菜单 17 项、全量离线 1,395 项通过。工作簿、表格和文档已复核。未连接外部账号或发布。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
