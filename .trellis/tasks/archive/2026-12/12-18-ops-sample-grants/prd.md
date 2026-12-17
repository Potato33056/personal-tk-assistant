# 广告账户确认和视频、封面接收时限

## Goal

核对本机广告连接一小时和网页登录时限，传完封面或视频后仅向有效登录返回确认，不连接真实广告和视频平台。

## Requirements

- 以已确认广告授权页与发布页操作为限，保留已有账户和已发布内容。
- 在模拟数据库中核对等待期间到期，不发送真实素材或广告请求。

## Acceptance Criteria

- [x] 获取选择清单、确认连接或断开期间到期不交付或改变账户。
- [x] 视频和封面在末次复查登录到期时只返回错误。
- [x] 复查有效登录的连接、断开、传输、取消和预览，更新专项与验收文档。

## Notes

5 个到期问题均复现并修复。关联测试 119 项与浏览器 46 项通过，重启保留账户和版本，视频及封面未留存。工作簿与 206 项逐一核对。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
