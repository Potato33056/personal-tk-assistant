# 运营中心视频素材、标题话题和封面预览

## Goal

复核 195、196、199 及关联项，仅在本机模拟发布服务处理素材，不调用外部账号。

## Requirements

- 按 WU 和网站公告复核 195、196、199，晚于 v3.3.2 的页面单独注明。保留普通服务未连接提示。
- 仅使用本机隔离演示。素材不提交真实服务，不发起账号连接、发布、投放或云端操作。

## Acceptance Criteria

- [x] 逐条核实原站公开的视频、标题、话题、封面显示条件及限制，未经核实的服务交互单列。
- [x] 用本机样本验证标题话题、默认封面、视频选帧、图片、返回修改、选错文件、取消和重试。
- [x] 验证会话、刷新与替换、主题密度与窄屏，确保无外发或发布请求，更新总表、开发和验收记录。

## Notes

1228 项离线通过。199 本机编辑和预览已验，195、196 仍待资产库与真实服务。未发布。见 notes/ui-acceptance-checklist.md#ops-video-preview。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
