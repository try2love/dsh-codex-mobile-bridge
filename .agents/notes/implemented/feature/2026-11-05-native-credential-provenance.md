# Agent Note: 报告模型认证的原生来源

Status: implemented

## 问题

独立资料目录不等于模型认证已经独立。Harness 在 POSIX 启动时会读取用户登录 shell；未在该档案保存的 API 凭据可以回退到环境变量。现有账号结果只报告“已配置”，远程入口无法区分该档案的文件凭据与共享环境凭据。API 插件还允许自定义 apiKeyEnv，不能仅检查固定 DEEPSEEK_API_KEY 是否存在。

## 决策

现有 account 返回的 sources 为每个已配置 provider 附加 credentialSource。官方账号只有原生 deepseekAccount 状态为 credential-stored 时标为 file；API 来源由该 provider 当前 settingsPath 下实际 apiKeyEnv 对应的 credentials.describe(ref) 决定，并附加公开变量名称 credentialRef。已知来源为 file、env、project-env、user-env，缺少或未知来源报告 unknown，不推测为文件凭据。

插件只查询 describe，不调用 resolve，不读取或传输密钥。原有 provider ID、目录、账号选择、模型列表及可用性语义不变；这些字段供网关对独立入口的写入进行判断，不改变默认接入。account 顶层始终返回 credentialSourcesVersion:1，包括 sources 为空时，用于区分新插件尚未登录与旧插件缺少契约。协议修订仍为 11，因为新增的是兼容的响应元数据；旧插件没有这些字段时，网关应明确缺少独立认证证据，不能影响默认档案已运行的连接。

## 备选方案

只检查固定凭据文件最简单，但无法证明原生 provider 当前使用的自定义 ref，可能错误放行另一个环境变量。清理网关继承环境有助于减少误继承，却不能阻止原 App 再读 shell。修改用户 shell、伪造空凭据或设置极短读取超时会改变原生行为，因此不采用。

## 影响

网关可只允许明确来自当前档案文件的模型认证，而保留默认档案及原生环境配置的既有行为。附加字段不证明账号仍有效或上游可达，也不替代操作前任务与会话身份核验。

此前笔记已按关键词核对：[独立源码约定](../architecture/2026-10-29-independent-plugin-repository.md)部分重叠并继续遵循；原生改名、新建模型、历史图片和手动模型笔记与认证来源判断无直接重叠，保留原决定。

## 验证

定向测试覆盖自定义 provider 与嵌套 settingsPath、file/env/project-env/user-env 来源变化、运行中改 ref、未知来源、未配置账号和当前模型匹配。夹具让 resolve 一旦调用就抛错；全部请求只访问本机测试服务，不连接真实账号或模型。仓库要求的 npm test 和 pack:local 检查本地协议及包白名单，不发布。
