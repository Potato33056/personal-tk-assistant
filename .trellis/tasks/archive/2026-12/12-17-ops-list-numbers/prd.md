# 运营中心 · 公开列表页码与店铺明细

## Goal

以官网公开访客列表复核 93、142、153 的页码、切换和筛选联动。关联店铺、健康及风控列表按已核实范围一并处理。

## Requirements

- 核对公开演示中的页码、页容量、焦点和明细入口。
- 对同类列表补数字页码，保留原有筛选、排序、翻页、历史链接与主题。
- 原版 CSV 文件及范围另列待核。用户已授权单独开发仅本机模拟店的星轨样表。

## Acceptance Criteria

- [x] 复核官网演示 42 条违规记录 20、20、2 三页及切换 50、20 回首页。
- [x] 六个核实过的列表可识别当前页，数字跳转保留条件与键盘焦点，首尾箭头受限。
- [x] 运行离线与浏览器回归，更新专项执行进度及开发文档。

## Notes

核实六张业务表后继续核对词库和判罚库，两处使用同一控件。公开筛出 112、125、147 件商品，确认满 8 页才折叠。离线 1,425 项通过，网页 34 项通过。详见 notes/ui-acceptance-checklist.md#ops-list-numbers。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
