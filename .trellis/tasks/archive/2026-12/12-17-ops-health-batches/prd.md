# 运营中心 · 原版健康分批同步和完整回执

## Goal

按 v3.3.2 原包 200 条混合分批顺序对齐星轨同步，保留旧服务兼容、已完成快照和按站点校验，不扩大个人信息上传。

## Requirements

- 按原包 200 条一批、违规优先，首批附带元数据。上报内容沿用星轨最小范围，按一二星明细和各星级计数处理。
- 旧版插件和旧版服务保持原单次同步。新服务仅在全部分批确认且设备、店铺、会话、开关及序号仍有效时提交一次。
- 乱序、重复、断批、换店、忽略、重新登录和错误不能覆盖之前的完整快照或重复触发补查。

## Acceptance Criteria

- [x] 覆盖 0、199、200、201、混合、两类各 1000 和模拟失败。
- [x] 验证旧库兼容、过期批次、跨设备、服务重开、撤权和同毫秒更新。
- [x] 跑现有插件和模拟服务回归并同步 206 项证据、测试、Git 与开发文档。

## Notes

已验 1,373 项离线、38 项同步专项、授权及并发、双配置和网页、深浅色及 206 行清单。75 部分实现，线上范围、保存及补查清单仍待核。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
