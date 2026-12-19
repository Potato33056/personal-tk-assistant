# 复核店铺还原、解绑与操作回执

## Goal

按原包 v3.3.2 复核 79、80 与关联 83、90、206。改正同一授权多次搁置还原的确认，补齐插件模拟解绑回执和会话保护，不猜线上重绑、历史及额度。

## Requirements

- 依据原包个人中心和官网店铺管理。区分搁置、还原、忽略和解绑。
- 仅模拟服务记录解绑确认，提交不重复。保留普通服务、既有授权和未决记录，不加次数限制。

## Acceptance Criteria

- [x] 同一授权经历多次反向操作不能把后来一次算到旧页面。
- [x] 解绑回执需与当前设备、授权及本次操作一致。未确认时不退出，已换登录或已切店时不清身份。
- [x] 覆盖原有服务、模拟多站、登录过期、窄屏和新旧客户端。更新专项进度和文档。

## Notes

70 项授权、回执、旧库和失效测试通过。个人中心 5 种宽度，网页 51 项、469 组尺寸回归。普通服务不开放解绑，长测及原版未核项单列。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
