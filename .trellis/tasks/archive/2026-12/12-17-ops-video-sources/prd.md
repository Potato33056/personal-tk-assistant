# 运营中心 195、196、199、203 · 生成记录和资产库选片

## Goal

接通本机样例视频选择与预览。保留原有文件上传、标题、音乐、封面和排期。

## Requirements

- 按网站可见控件和授权说明区分生成、资产库与自行上传，排除不可用记录，标识曾发布的样例。
- 仅在已启用回环发布的本机登录后使用样例。未证真实接口、归属和投递不推测。
- 平台生成直发预览固定 AI 标记，自行上传可选。取消或失败不能损坏原视频与封面。

## Acceptance Criteria

- [x] 核对空记录、旧记录、缺失、来源不符和重试。外部、普通服务与设备会话不能读取。
- [x] 三种来源分别验证播放、首帧、标题与 AI 标记，切换时旧视频保留至新片可用，确认不实际提交。
- [x] 复验深浅色、跟随系统、键盘操作、窄屏与本机回归。更新 206 项工作簿和开发文档。

## Notes

离线 1324 项、发布 14 项、广告 30 项、网页 30 项通过。第 195 项限本机选片和预览，实盘素材和投递待核。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
