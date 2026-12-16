# 运营中心 185，商务中心关系与权限

## Goal

仅本机模拟广告户验证两类商务中心角色、TikTok 号及店铺关系，核对可挂车资格和所属计划入口。

## Requirements

- 按官网商务中心页和更新记录核角色、三栏、筛选、空态与站内跳转。
- 中心切换必须隔离，缺少数据不补权限，未接授权入口明确标注。
- 复用本机广告模拟开关与现有网页登录限制，保留普通未连接页及其原有操作。

## Acceptance Criteria

- [x] 中心切换、管理员与成员、现有视频权限与已连接广告户关系有正反例。
- [x] 核对站内看计划链接、重读与会话边界，普通服务无模拟数据。
- [x] 离线和隔离浏览器通过，206 项表、专项进度、交接同步。

## Notes

两个中心、三个页签、角色、可挂车资格、店铺归属与按户跳转已验。离线 1265 项、隔离广告 14 项、原菜单 15 项通过。206 表已复核，完成 123 项。未接真实扫码或绑定。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
