# R33 个人离线包和 R32 本地更新

## Goal

整合个人版九站类目、风险核对、健康卡片和已验收商品工作台，为 R32 提供独立完整离线包和本地更新入口。

## Requirements

- 用户补充优先交付当前完整扩展，检查商品工作台分支和未提交变动。发布可独立使用的更新助手包及其原始扩展 ZIP。既有测试扩展可按原路径升级和回退。
- 供个人本地模拟使用，不做商用、充值和次数计数。不改线上服务、R5、R32 文件和用户历史记录。
- 构建在新 reports 目录。以已交付的 R32 为本地更新来源，更新过程不上传文件。拒绝错误版本和破损输入。
- 工作台和运营网站用同一份整合源码。只带交付所需的静态文件、预览服务、文档及运行时。

## Acceptance Criteria

- [x] 核对两个分支的已验收提交、共同基线和整合源码。保留旧分支、原包与两个 dist。
- [x] 从同一组提交生成两份相同的完整包，按旧包和新包的完整摘要双向核对本地更新。
- [x] 离线启动、页面与商品工作台冒烟、进度和使用说明通过。仅使用独立模拟资料，保留长测待办。

## Notes

整合提交 870d9a2 的 1608 项离线测试通过。已交付完整扩展和独立更新 ZIP。R30、R31、R32 副本升级、回退和重新升级通过。验证 15 页、九站、三份旧包离线更新及订单抽屉五种视口，未接真实平台。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
