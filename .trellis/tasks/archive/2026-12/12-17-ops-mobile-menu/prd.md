# 按官网访客断点修正运营中心窄屏导航和待办首屏

## Goal

复核原表 86、95 和增补 96、97、98、100、205。保留星轨主题、密度、登录、刷新与帮助。

## Requirements

- 1024 像素及以下从左上角展开分组导航，1025 及以上恢复桌面偏好。
- 访客、登录、外部货盘入口各自保留。收起时不抢表单焦点，不改变访问权限或发起商家查询。
- 复核窄屏待办行的点击范围和间距。保留深浅色和密度。

## Acceptance Criteria

- [x] 浏览器验收断点、访问范围、待办、收起、滚动、Esc 及焦点。
- [x] 回归网页、登录和本机模拟，补充验收文档。
- [x] 复核总表、电子表格和当地 Git 变更。

## Notes

核对官网访客 1024/1025 宽度。浏览器 49 项、469 组尺寸、165 张图，单测与服务 89 项，离线 1,463 项。深浅色和旧布局偏好检查通过。见 notes/ui-acceptance-checklist.md#ops-mobile-menu。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
