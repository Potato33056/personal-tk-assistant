# 模拟店导出前最后核对原登录与筛选

## Goal

只允许三种星轨样表。复查第一次加载下载组件时，模拟账号和列表变动后的下载范围。

## Requirements

- 核对现有三页的已生效筛选、排序和分页，保留表头与星轨样表标记。
- 延迟首次加载，对照过期、切换登录、筛选或站点变化后能否误下旧文件。
- 只使用回环模拟网页，保留原版 CSV 列与范围待核记录。

## Acceptance Criteria

- [x] 记录失败场景并在隔离浏览器复验新版，未变动的下载要能完成。
- [x] 验证三页样表、字节和范围以及原文件下载、退出、空列表、跨页和真店隔离。
- [x] 更新 Git、本机开发与专项验收记录，保持原版格式待核。

## Notes

第九十二批。10 项浏览器下载、69 项资金导出、17 项指定文件和会话、1,478 项离线检查及专项逐行复验通过。仅本机模拟店导出星轨样表，原版文件列与范围待核。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
