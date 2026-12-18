# 把运营中心本机选品榜接到插件销量榜单

## Goal

按 P7 和 G1 核对 175、176、179，复用九站网页选品、收藏及货源，仅在已配对本机模拟环境启用。保留官网入口、超时与既有商品功能。

## Requirements

- 按原包的嵌入、国家和面板来源及官方指南复用已核页面。
- 本机模拟店的插件与网页共用现有模拟结果和收藏。
- 保留登录检查、外站原入口、快捷操作和超时提示。不解绑、不操作真实授权、不收费。

## Acceptance Criteria

- [x] 仅在配对的本机选品模拟服务和同源模拟页加载同一榜单。不传账号令牌，不自动查询，不增加权限。
- [x] 核对九站、默认地区、原有嵌入、收藏双向读回、货源和同款。切换用户或页面后停止旧操作，保留未核导出说明。
- [x] 验证插件、网页、主题、宽窄视图和短回归，更新专项表与开发记录。

## Notes

已验实际 MV3、网站、地区、双向收藏、退出和冲突。三组尺寸适配，保留原入口与现有权限。只开本机联动，未计次或接入线上，原版导出等继续待核。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
