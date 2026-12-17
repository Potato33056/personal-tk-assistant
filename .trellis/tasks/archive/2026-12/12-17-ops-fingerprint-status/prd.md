# 对齐全部商品的四种主图指纹提示

## Goal

复核 158、159、161、162、164 的主图指纹说明和增量读取。区分已算、待重算、未算和纯色图，不改变判罚、店铺授权、商品数量和检测结果。

## Requirements

- v3.3.2 原包指纹版本及字段与公开演示逐行核对。只为有证据的记录显示相应提示。
- 保留列表、风险、排序、历史任务和增量同步。不给私服判罚或阈值增加规则。
- 模拟站点和账号数据独立，不在插件徽标、只读查询或用户界面传出原始指纹。

## Acceptance Criteria

- [x] 在架 208 行与下架 11 行逐店核对。原始指纹、算法和低信息标志缺失时不生成未经确认的值。
- [x] 复验增量更新、键盘、触屏、深浅色、翻页和提示关闭。
- [x] 更新专项、项目总表、验收和本地 Git。

## Notes

逐店核对 219 行，全量离线 1,446 项和网页 40 项通过。见 ops-fingerprint-status。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
