# 已确认的本店判罚与补查图文分开

## Goal

按原包 P10 和官网 1.3、2.2 核对供给的工单、商品关系，补齐未同步时的本店判罚列表及多单关系，不推断对象号。

## Requirements

- 仅根据明确授权下原包格式的工单和商品清单补齐，不根据违规对象编号或同名匹配。
- 仅在本机模拟服务重现原站供应的关系，不访问真实店铺、比特 R5、广州或正式包。

## Acceptance Criteria

- [x] 已确认的本店工单与商品号无需等图文或商品同步，未知在售不当成已下架或在售。
- [x] 不同授权、不同站、重复工单和未确认对象均不关联。补到图文后沿用一件商品及各自工单。
- [x] 验证插件、网页、数据库和原有图文，更新专项对照与开发记录。

## Notes

补图前由 0 件修正为 2 件，3 组工单关系，113 项和浏览器检查通过。原站清单生成规则待核。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
