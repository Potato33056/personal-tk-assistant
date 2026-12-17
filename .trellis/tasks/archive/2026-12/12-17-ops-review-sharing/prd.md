# 按跨店评价允许字段复核旧库和旧服务回包

## Goal

核对原表 74、75、94。用本机假数据验证跨店回包、插件展示和导出不透传未知买家信息。保留本店原有读取和历史数据。

## Requirements

- 新旧服务回包和共享数据沿用星轨已有的评价字段，保留一二星、完整性、计数及读取状态。
- 仅构造模拟旧库和模拟旧服务，保留本地原评价与导出，不改数据库内容。
- 不新增原站未核实的遮盖算法、留存期限或上传范围。

## Acceptance Criteria

- [x] 本地验证旧库回包与插件接收，网页、两套设备和导出不含额外买家字段。
- [x] 保留一二星明细、中好评计数、图片、失败旧值与未读状态，回归服务和插件。
- [x] 更新对照表、开发与验收记录，复核工作簿。

## Notes

先用虚构旧记录复现三项，再验证网页、两设备、绑定、共享列表与下载，读后原值不变。专项 70、离线 1,463，插件下载 13 次，网页模拟 47 项。详见 notes/ui-acceptance-checklist.md#ops-review-sharing。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
