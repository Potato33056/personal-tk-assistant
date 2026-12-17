# 星轨样表逐项核对数据时间和筛选范围

## Goal

复核 93、142、153 的本机模拟 CSV。区分摘要与回款、流水和退款各自时间，核对当前筛选下跨页导出的实际内容。

## Requirements

- 只对本机预设的独立模拟店启用星轨样表。原件列名、格式和范围待核。
- 时间与状态按各项数据分别读取，未读、已跳过和沿用旧记录均可分辨。
- 只导出已应用筛选、排序下的全部匹配行，超出一页仍保持顺序。

## Acceptance Criteria

- [x] 复核部分失败、旧时间、未读与零值、覆盖不足和拒绝下载场景。
- [x] 复验模拟浏览器下载、浅深色、离线用例和端口限制。
- [x] 更新专项表、交接文档、UI 验收和本地 Git。

## Notes

仅星轨模拟样表。已验 201 行跨页顺序、实际浏览器下载和权限，离线 1454、网页 43、资金与导出 50 项通过。见 ops-sample-freshness。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
