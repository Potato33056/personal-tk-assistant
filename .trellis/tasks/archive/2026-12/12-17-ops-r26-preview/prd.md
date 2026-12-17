# R26 离线运营中心更新与成品核对

## Goal

交付第八十七至九十批可直接预览的配套测试更新。旧版本保持原样，联测使用新目录。

## Requirements

- 在离线进度对照中加入 R25 基线，核对第八十七至九十批的本机结果和待核项。
- 从明确的本地提交构建测试插件、本机服务和说明。只用独立目录和模拟数据，不使用正式发布流程。
- 验证功能介绍、资金明细、登录到期、历史回执及跨版本升级。保留已交付包和两处发行目录。

## Acceptance Criteria

- [x] 进度页比较和 206 项核对表一致。
- [x] 验证完整解压件、插件和网页联动、三种样表及旧版副本升级。
- [x] 更新交接、开发文档、校验文件和本地 Git。

## Notes

构建点 63c04c6。12 组解压验收、70 项配套服务和 10 组浏览器联测通过。R6～R25 共 20 次旧版升级和 12 组到期恢复通过。记录默认收起菜单时旧测试的失败和调整。第九十一批及其后的修正未入此包。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
