# 栈记 StackNote · 博客前端

单人作者的技术资料分享博客前端，pnpm workspace monorepo。前台与后台**分别构建、分别发布**。

- 后端仓库：[zhuqingzhi777/blog_backend](https://github.com/zhuqingzhi777/blog_backend)
- 设计基线：`docs/03-架构设计说明书.md`、`docs/04-详细设计-数据库设计与API契约.md`（项目工作区）

## 目录结构

```
apps/site        前台（首页 / 文章列表 / 分类 / 详情）
apps/admin       后台（登录 / 文章管理 / Vditor MD 编辑器）
packages/shared  MD 渲染管线、DTO 类型、API client、设计 token
```

## 构建

```bash
pnpm install --frozen-lockfile
pnpm build:site     # → dist/site/
pnpm build:admin    # → dist/admin/（可独立发布）
pnpm build          # 两者全构建
```

产物为纯静态文件，由 nginx 按域名分发，无 Node 常驻进程。
站点名等常量统一在 `packages/shared/src/config.ts`，不要在业务代码里散落字面量。
