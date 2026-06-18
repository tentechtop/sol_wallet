# Design QA

## Reference

- 目标方向：`第一张图的信息排版 + 第二张图的整体深色风格`
- 重点约束：
  - 黑色全局背景、深色信息卡、白色主文字、绿色/紫色状态强调
  - 资产首页保留顶部品牌、状态条、总资产、透明/隐私分区、快捷操作、最近活动、底部四栏导航
  - App 安装图标替换为新的 Solana 风格黑底渐变图标

## Prototype Captures

- `F:\workSpace2029\poswallet\design-qa-home.png`
- `F:\workSpace2029\poswallet\design-qa-wallet-home-mobile.png`
- `F:\workSpace2029\poswallet\design-qa-transfer-mobile.png`
- `F:\workSpace2029\poswallet\design-qa-privacy-mobile.png`
- `F:\workSpace2029\poswallet\design-qa-node-mobile.png`

## Comparison Notes

### Home

- 已对齐顶部品牌区、右侧图标预览、三段式状态条、大号总资产卡、透明/隐私双分区、快捷操作行、最近活动区与底部导航。
- 结构采用第一张图的首页排版，整体材质、配色和导航改为第二张图的深色风格。
- 主资产区、快捷操作区、最近活动列表、底部导航均已切成统一的暗色金融工具样式。

## Findings

- P0: none
- P1: none
- P2: none
- P3:
  - Web 预览环境下未接入真实链上资产响应，截图里的金额仍显示为占位值 `--`。这不影响版式验收，但真实数值仍以原生运行时为准。
  - Playwright 被用于本地截图验收；内置 Browser 插件在当前线程环境里未作为最终截图通道。

## Final Result

passed
