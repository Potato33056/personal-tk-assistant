# 运营中心跨账号视频统计与表格

## Goal

核对 201 的已公开指标、筛选、时间排序和导出字段，只用模拟账号。

## Requirements

- 复核发布页 WU 的账号统计、读取范围、排序、导出时使用的字段和封面。
- 在本机隔离服务使用合成统计与封面测试带图工作簿，继续禁用真实授权、上传、投放与发布。

## Acceptance Criteria

- [x] 按账号隔离，核验未授权、部分读取、过期会话、空值和同名账号。
- [x] 核验时间和四个指标排序、跨页、封面缺失与十个导出字段，不用真实外链。
- [x] 复验主题、窄屏与工作簿，更新总表和验收。

## Notes

第 201 项按本机模拟验收完成。全量 1235 项、菜单 15 项和发布页 6 组流程通过。两份 Excel 逐行核对配图。真实账号和平台数据仍待 194，详见 notes/ui-acceptance-checklist.md#ops-video-data。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
