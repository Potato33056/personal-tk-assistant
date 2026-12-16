# 运营中心 116 · 店铺备注与头像展示

## Goal

按官网演示和公开表单核对备注入口、保存、显示和复制，保留未证实的头像来源。

## Requirements

- 以已核表单的五十字、已有店铺 ID、清空回店名为准，不把备注写到卖家后台。
- 独立站点绑定、登录保护、读回核对、跨页搜索与无头像回退。保留既有授权、同步与演示入口。
- 仅使用隔离模拟数据，不读真实商家，不改 R11、比特和广州。

## Acceptance Criteria

- [x] 核对空值、限长、保存、撤回、跨站同号和多窗口冲突。
- [x] 验证网页展示、复制、过滤、头像失败回退和原有深浅色及密度。
- [x] 回归测试、更新盘点和开发交接。

## Notes

第 116 项按网页范围完成。已验站点隔离、保存与清除、丢失回执、头像加载失败及跨页复制与搜索。真实头像采集来源未核。证据见 notes/ui-acceptance-checklist.md#ops-shop-remarks。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
