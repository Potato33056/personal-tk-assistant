# 功能介绍总览、店铺安全和保证金示例

## Goal

复核官网功能介绍三个主题与窄屏入口，补全已确认的交互，同时保留星轨主题、密度和原有引导。

## Requirements

- 按公开未登录介绍页核对总览、安全和保证金的示例结构、站点和原有跳转。
- 仅使用明确标注的演示数据，介绍页不读取已登录店铺明细。保留启动引导、键盘、原有站点、深浅色和密度。
- 图形和图标采用本地实现，缩放查看时内容不遮挡。保留与业务列表和原版账号数据的区别。

## Acceptance Criteria

- [x] 复核三个主题、站点、动画偏好、返回和页面链接。
- [x] 验证桌面、平板及 320 至 390 像素窄屏的深浅色和触控，复验离线及本地网页测试。
- [x] 同步第 99 项、关联项目、开发文档和本地 Git，未验证的线上行为仍待核。

## Notes

第八十七批复核 99、86、91。官网公开演示与插件证据分列，星轨保留辅助操作和首用引导。离线与网页记录见 notes/ui-acceptance-checklist.md#ops-intro-demos。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
