# 运营中心 · 三页 CSV 请求与文件核对

## Goal

按已核实的导出参数和文件名规则处理保证金、在途和违规，未知列及范围不猜。

## Requirements

- 根据 WD、WF、WV 核实筛选、排序、非分页下载、文件名、失败与重试。保留访客、登录演示和插件 Excel。
- 在本机明确提供文件来源时处理已绑定模拟店的下载，默认不伪造字段或返回条数。跨站同号及未经核实的条件禁止扩大范围。

## Acceptance Criteria

- [x] 筛选和排序映射、文件名和原始字节、取消与错误、旧结果和跨会话、非网页通道与默认服务。
- [x] 复验已绑定、访客和已登录演示三页，离线与浏览器回归。
- [x] 更新进度、工作簿与交接，保留实际文件及行范围待核。

## Notes

网页和 CSV 专项 54 项、浏览器接收文件 5 项、菜单 17 项、网页 31 项及离线 1,401 项通过。工作簿公式、十处变更及 206 行均核对。保留真实输出列与返回范围待核。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
