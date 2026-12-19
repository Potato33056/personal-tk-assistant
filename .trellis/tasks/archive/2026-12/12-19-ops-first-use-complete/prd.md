# 核对首页首次使用到首家模拟店的完整路径

## Goal

复核原始第 86 项，独立配置验证首次使用。发布安装地址和人工安装另列保留。

## Requirements

- 按原始五表的第 86 项及登录与授权 01 核验，不访问真店。
- 保留已有安装页安全限制、词库权限、筛选、深浅主题和旧任务。

## Acceptance Criteria

- [x] 按最初第 86 项对照游客、同账号空店、刷新、演示和对应卡片的范围。
- [x] 商品页能返回演示，取消首次绑定不留下店铺，确认绑定后原窗口刷新不再带演示筛选与旧行。
- [x] 独立配置加载本地插件完成首绑和短验收，正式安装站和人工安装另列保留。

## Notes

原五表第 86 项的网页和本机模拟首绑路径已验证。独立配置预加载扩展，发布前仍须检查正式安装地址及人工授权，详见 notes/ui-acceptance-checklist.md#ops-install-release。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
