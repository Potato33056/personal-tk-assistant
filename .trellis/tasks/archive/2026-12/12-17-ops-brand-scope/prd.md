# 运营中心 · 品牌词范围和判罚依据

## Goal

根据公开判罚库核实全局词、分国词的显示顺序、来源、出现次数和依据，保留未验证提取规则。

## Requirements

- 按公开演示核对相同品牌词的全局覆盖、手工与提炼来源、忽略和筛选变化。
- 展示已有判罚证据，核对排序、次数为零或缺失和国家选项。未核对的云端提取、管理权限与真实判罚保留待核。

## Acceptance Criteria

- [x] 使用明确的模拟证据核对全局和分国范围、同名混合、撤回与旧数据。
- [x] 本机核对分页、来源、次数和证据、深浅色、紧凑与窄屏、关联商品提示。
- [x] 更新开发记录及总表。

## Notes

商品和只读查询 81 项、离线 1,387 项通过，网页 31 项、419 组尺寸、121 张截图。核对 30 行及多国提示，同名分国记录与商品风险保留。仅使用公开演示，无线上写入。品牌提取和真实样本待核。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
