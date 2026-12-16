# 运营中心 182、183、185、190、193、202 · 广告户单独连接与撤销

## Goal

按官网可见说明验证模拟广告账户授权确认、超时、回到原账号及断开后的读写范围。

## Requirements

- 仅在已启用的本机模拟广告服务使用固定广告户。不给普通服务加授权写入，不调用外部平台。
- 按官网提示只断开指定广告户，保留平台计划、独立发布授权和旧回执。账号变更和过期时拒绝本次操作。
- 在报表、商务中心、素材、建计划、自动规则及转广告入口核对可用范围。

## Acceptance Criteria

- [x] 验证一小时失效、取消、不选、换会话、并发、旧页面写入、版本核对与重启。
- [x] 按账户验证可见计划与商务中心、商品、规则、发布关联，断开不改计划，重连后旧版本不能修改。
- [x] 网页完整回归，验证深浅色、窄屏与禁止外部请求。更新 206 项和开发文档。

## Notes

离线 1321 项、广告 30 项、发布 11 项、网页 30 项通过。182 为部分实现，真实授权及执行待核。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
