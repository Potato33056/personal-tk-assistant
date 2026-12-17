# 用自己的助手查询星轨模拟店

这个独立工具只读取星轨内置样例。它不会连接已登录的网页、插件、店铺或外部账号，也不会启动网络服务。不要向它传入账号、密钥等信息。若在其他软件中使用助手，该软件可以看到查询内容和模拟结果。

## 启动

支持标准输入输出的 MCP 客户端可在本机启动 Node.js 22 或更高版本。把下面的脚本路径换成解压位置的绝对路径。Windows 路径可以用正斜杠。命令行参数逐个填写。

```json
{
  "command": "node",
  "args": ["D:/星轨/operations-service/read-mcp.mjs", "--sample"]
}
```

启动后由客户端完成初始化。单独双击文件不会打开页面。断开客户端会结束本次会话。每次启动都从内置样例重新开始。没有设置登录、索要令牌或绑定真店的步骤。

## 试用

可以让助手先查数据大盘，再查三天内到期、仍能申诉的违规。也可以先查保证金列表，从同一行取出店铺 ID 和地区，再查这家店的提取流水。

大盘的 `data.todo` 放待办，旧版使用的 `data.pending` 也能读取同样的内容。下面是星轨样例的字段名。模拟授权没有开启店铺健康统计时，结果省略申诉和未回复差评。缺失或空值表示无法确认。

| 大盘待办 | 复核明细 |
| --- | --- |
| `due_3`、`due_30` | 查违规时传 `due_days` 为 3 或 30，按未来截止时间筛选可申诉记录 |
| `unreplied` | 健康页按店累加未回复条数。不能拿店数代替 |
| `deposit_due` | 保证金筛选 `issue=due`，平台判定不足额的店优先 |
| `stale`、`never` | 分别筛店铺的 `sync=stale` 和 `sync=never`，区分超过 30 天未更新和从未同步 |

| 想查看的内容 | 工具 | 参数示例 |
| --- | --- | --- |
| 数据大盘 | `tk_get_overview` | `{}` |
| 在用和搁置的店铺 | `tk_list_shops` | `{"shelved":"all"}` |
| 有未回复差评的店 | `tk_list_shop_health` | `{"unreplied":true,"recent_limit":3}` |
| 即将到期的申诉 | `tk_list_violations` | `{"due_days":3,"sort":"deadline"}` |
| 有本人判罚记录的商品 | `tk_list_risk_products` | `{"penalized":true}` |
| 单店保证金流水 | `tk_list_deposits` | `{"shop_id":"DEMO-SG","region_code":"SG","limit":3}` |
| 单店回款记录 | `tk_list_funds` | `{"shop_id":"DEMO-US","region_code":"US","limit":5}` |
| 生效中的共享判罚品牌词 | `tk_list_brand_words` | `{"status":"active","sort":"hits_desc"}` |

## 结果和限制

- 数据中会标出 `sample: true`。7 家在用店、1 家搁置店共用网页演示模型。列表默认每页 20 行，品牌词 50 行，上限 100。仅资金明细使用 `limit`，默认 500、上限 2000。店铺 ID 和地区保留原样。没有数据时要区分未知和零。
- 本机金额使用十进制字符串，时间戳按毫秒计算。品牌词是共享示例，店铺、商品和流水只读当前模拟授权的站点。商品的 `penalty.tickets` 是本店工单，`comparison_samples` 是比对样本。只有判罚记录时，比对样本可以为空。
- `synced_at` 按当前记录所属部分显示。健康列表取健康页时间，违规取该店违规时间，商品取商品清单完成时间。保证金流水和回款明细可能沿用旧结果，其时间可能早于摘要。只有判罚记录且没有商品清单时，不填商品同步时间。
- 同一模拟账号每分钟最多 600 次读取。达到上限时，助手收到 429 和需等待的秒数。缺少配对的店铺 ID 或地区、筛选与排序不适用于所选视图时，先核对提示中的参数名。
- 名称、筛选参数和限制对照[极光接入指南](https://vi.91jiguang.com/api/v1/agent-guide.md)与[公开接口说明](https://vi.91jiguang.com/api/v1/openapi.json)。本机采用 [MCP 2025-11-25 标准输入输出](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)。授权只在进程内模拟，数据字段采用星轨本地格式。没有取得原站账号的明细回包，未对接生产密钥、积分或账号权限。
