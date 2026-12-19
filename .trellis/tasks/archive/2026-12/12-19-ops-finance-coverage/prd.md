# 核对退款唯一性及回款分页覆盖起点

## Goal

对照极光 3.3.2 原版账务读取与本机分项留存，复核 94、133、140、145、152、154，不调用真实商家接口。

## Requirements

- 沿用原包分页、金额和店铺授权，保留上次有效的独立时间。
- 只用模拟响应，不推定本人汇率与服务留存规则。

## Acceptance Criteria

- [x] 用极光 3.3.2 原函数和模拟分页对照付款记录，末笔时间缺失时保留前一页已确认的起点。
- [x] 退款只保留当前分页能完整核对的唯一单号，缺页、重单或其他交易字段不覆盖上次退款，空结果仍可清空。
- [x] 分项更新与旧库验证通过，更新专项 206 项总表与开发记录。

## Notes

对照原包核实三组退款编号与三组回款起点。资金 61 项、全量离线 1545 项通过。保留原站历史规则待核。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
