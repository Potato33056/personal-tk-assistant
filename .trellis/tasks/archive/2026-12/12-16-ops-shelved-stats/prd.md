# 核对搁置范围及店铺同步筛选

## Goal

按公开搁置说明区分在用统计和历史，核对首次同步、超过三十天与统计范围，保留保证金及既有授权。

## Requirements

- 按官网确认框的实际说明，对照星轨四页及关联统计。搁置、忽略及解绑分开。
- 核实未同步及超期的标签、条件、店铺范围和入口，无法确认的不补造。

## Acceptance Criteria

- [x] 用有记录的搁置店核对店铺、违规、健康、商品和大盘各统计口径及还原。
- [x] 对照原包和公开条件，保留搁置店历史与保证金、在途、授权和忽略的既有范围。
- [x] 验收未同步与超期筛选、深浅主题、窄屏、跨站和跨页，更新进度、工作簿和开发记录。

## Notes

1208 项离线、9 项授权、网页 29 项及 418 组尺寸、双配置与双站资金商品验收通过。79、92 仍按原验收条件保留，未动云端或比特 R5。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
