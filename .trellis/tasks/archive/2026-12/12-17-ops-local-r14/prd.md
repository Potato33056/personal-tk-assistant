# 星轨 R14 · 截流选品与货源本机更新整包

## Goal

按当前进度生成独立测试包，增加已核对的选品和货源样本，保留内置三种模式、更新和回退。

## Requirements

- 从本次已提交的版本隔离构建。保留 R13 和更早的成品、两处原 dist、正式包及比特 R5。
- 只在本机店铺模拟开启选品样本。单独验证翻页、收藏、白牌、货源及本机预览，说明不使用真实额度。
- 保留更新助手和明文使用说明，独立解压并验包。不启动真实店铺或外部服务。

## Acceptance Criteria

- [x] 复验独立解压件、三种本机模式、临时账号、模拟选择与报价。
- [x] 广告、发布、店铺、资金、网页、只读助手和隔离插件联测通过。
- [x] 验证 R6～R13 八个临时副本更新和逐文件备份，更新文档。

## Notes

解压、三入口、插件和八个升级副本通过。安装包取自 0bd9ec6，只在独立测试环境运行。首次浏览器权限弹窗未验。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
