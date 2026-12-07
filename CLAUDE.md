# agentx

本地 Anthropic/OpenAI 兼容适配器：Claude Code / Codex 经它接入 OpenCode、DeepSeek、OpenRouter 以及用户自定义 Provider。用户文档见 `README.md`。

## 命令

```bash
npm ci              # 安装精确依赖
npm test            # tsc 构建 + node --test（含 docs/architecture/security/no-network 检查）
npm run lint        # ESLint
npm run typecheck   # tsc --noEmit
make check          # test + lint + npm pack --dry-run
```

单个测试文件：`npm run test:one -- dist/test/<name>.test.js`

## 两条无法自动检查的规则

- 不要为了让改动通过而删改、跳过既有测试或降低断言强度。
- 用户可见行为变化必须同时更新 `README.md` 与 `README.zh-CN.md`；测试只核对命令、端点、模型表和凭据变量，其余文字不会替你发现。
