# Agent Note: 原生会话改名与新建时选择模型

Status: implemented

## 问题

原生 Session 仍已加载但 Agent 不存在时，插件把改名能力判为不可用。新建会话也没有在首条消息前应用远程选定模型，不能保证用户选择的模型承担第一次运行。

## 决策

原生改名复用 sessionTitle 服务，按 session ID 从原生 Session store 获取对象，缺失时才查询已有 Agent.session。改名后核对同一对象、cwd 和原生标题；无法确认时返回未知结果，不重放写入。不调用会恢复冷 Agent 的 sessionController.rename，也不编辑历史文件。

新建保持原生 create 路径；请求含模型时，在返回 ready 前调用既有 settings/selectModel 并核验结果。此过程不发送 prompt。状态声明 createModels，消息修订提升至 10，供网关拒绝旧插件静默忽略模型。未指定模型的原有调用保持原生默认。

独立仓库仍是运行时主源；Bridge 从本地固定提交同步，不发布。此前记录按模块分类核对：[独立源码约定](../architecture/2026-10-29-independent-plugin-repository.md)部分重叠，保留；[手动模型选择](../bug-fix/2026-10-29-manual-model-selection.md)的原生核验机制继续复用；历史图片笔记与本次无关。

## 备选方案

直接调用 sessionController.rename 路径最短，但会恢复冷 Agent，不能用于只改元数据。继续保存网关显示别名可以处理更多历史会话，但不能满足宿主机同步改名。创建后先发送再改模型会让首条消息使用错误模型，所以不采用。

## 影响

新增能力使原生标题与远程标题一致，并让首条运行沿用已选择的模型。完全未加载的原生 Session 仍须先连接后改名，不为改名激活会话。模型设置失败可能留下已创建的空会话，结果不得作为可再次无条件创建的成功回执。

## 验证

本地插件测试覆盖只有 Session 没有 Agent 的原生改名、未确认读回不重放、cwd/身份保护，以及新建后先 selectModel 且不调用 prompt。包测试验证白名单和可重现归档。实际桌面验收由网关整合后的独立聊天执行；插件夹具不等同原 App 实测。
