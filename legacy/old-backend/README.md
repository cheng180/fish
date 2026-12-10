# old-backend（归档）

`apps/api` 在 `943e4d5`（tag `v1-igloo`）时的源码快照，共 89 个文件，不含 `node_modules`、上传文件和日志。

- 只作归档参考，不参与当前 `pnpm` workspace 构建。
- 当前后端仍然是同一套 NestJS + TypeScript 代码，位于 `apps/api`。
- 需要完整旧版运行环境时使用 tag：

```bash
git checkout v1-igloo
pnpm install
pnpm --filter @fish/api dev
```

共享契约 `packages/contracts` 也保留在主仓库；本快照没有复制它。
