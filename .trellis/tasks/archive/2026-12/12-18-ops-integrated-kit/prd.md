# 本机运营中心整合交付

## Goal

交付一个可连续使用的本机模拟测试包，含用户确认已完成的新商品工作台分支。

## Requirements

- 仅在本机整合现有模拟店和广告、发布、选品，保留临时演示、旧插件更新方式及备份。整包可直接解压运行。
- 专用目录保存模拟店操作。关闭重开不覆盖原资料，不读取其他配置。样表不进入真店或正式服务。
- 不改比特 R5、广州、两处 dist、正式安装或商品工作台分支，不臆测未核实的对接。

## Acceptance Criteria

- [x] 从解压件启动本机套件，登录一次，在同一窗口核对店铺、资金、违规、商品、选品、广告和发布。
- [x] 检查隔离、重复打开、关闭重启和历史，保留旧启动方式、原包、更新助手与备份。
- [x] 逐项验证模拟样表和已有操作，说明数据保存范围、未接入服务和实际使用步骤。
- [x] 整合商品工作台 5075e9f 与运营中心 2f35fe9 的插件，逐文件比对，旧分支不变。在独立环境验证新旧任务。

## Notes

按用户补充整合商品工作台 5075e9f 及运营中心 2f35fe9。首次压缩、重新打包、从两份提交干净重建的 SHA-256 相同。独立快捷体验、模拟导出和关闭重开通过。运营 1506 项全过，整合树 937 项通过，跳过的原包 12 项在运营仓库按名称复核通过。未连接任何真实订单。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
