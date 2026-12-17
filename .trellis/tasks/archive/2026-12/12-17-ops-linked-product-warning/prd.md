# 跨店同款的 AI 检测标签与证据归属

## Goal

核对官网 v3.1 公告和公开风控列表。保持同款来源独立，不能把提示当成本店检测记录。

## Requirements

- 仅对已具备证据的同款风险显示官网 AI检测 标签，保留其他店铺同款说明。
- 检查来源身份、同号异站、缺失主图、商品变化、下架、撤权和无直接检测结果的显示。未知模型与判同口径仍待核。
- 遵守星轨深浅色与密度，保留其他证据、旧任务和筛选。只用本机模拟，不请求原站检测。

## Acceptance Criteria

- [x] 用模拟证据、商品和两家店复核大盘、列表与徽标，阻止来源错误的提示或二次传播。
- [x] 验证同款风险标签、判罚和其他原因并列，复核深浅色及窄屏、无额外业务请求。
- [x] 补专项、总表、验收、对接文档及本地 Git。新结果与已交付包分开。

## Notes

第九十一批，店铺和商品身份冲突时不采纳旧检测，独立核实判罚。网页显示跨店同款检测来源。1,478 项离线、18 项浏览器、469 组尺寸及总表逐行复验通过。完成 142 项，余 64 项。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
