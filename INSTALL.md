# 安装 & 快速选择（`@pipefactory/dsh-plugin-amp-picker`）

[README](README.md) 给了最短的安装命令；这份文档补充前置条件、更新、本地开发、卸载与排错。

## 前置

| 项 | 说明 |
|---|---|
| DSH | 在 `0.3.0-rc.2` 的 Web GUI 上验证；其他版本未逐一验证 |
| 平台 | 只声明 `dsh.client.platform: "web"`，插件读取的是本机工作区，当前仅支持 Windows |
| 运行时 | 零 npm 运行时依赖、无安装脚本；不声明 `engines.dsh`，不会在安装或启动时额外挡版本 |
| 包来源 | 公开 npm 包 `@pipefactory/dsh-plugin-amp-picker`（可用 `npm view @pipefactory/dsh-plugin-amp-picker version` 核对） |

插件依赖 DSH 的 `connection.fetch.register`、`sessions`、`workingDirectory`、`sessionQuery`，以及浏览器端 `slots`、`conversation`、`inputTriggers`、`locale` 公开接口。Host 路由为 `POST /api/amp-picker.list`（工作区目录）和 `POST /api/amp-picker.replies`（当前 Session 最终回复提及且仍存在的本机文件）。

## 一、从 npm 安装（推荐）

`<profile>` 指 DSH 的 profile 名，常见是 `web`：

```powershell
dsh plugin --profile web add @pipefactory/dsh-plugin-amp-picker
```

这条命令通过 pnpm 把包写入 profile：

1. `<profile>/package.json` 的 `dependencies` 增加 `"@pipefactory/dsh-plugin-amp-picker": "^0.1.0"`（registry 版本范围，不是本地文件或 Git 地址）；
2. `dsh.profile.bundles` 自动登记 `@pipefactory/dsh-plugin-amp-picker`；
3. 宿主挂载包内的 `cordis.patch.yml`，插入 `id: amp-picker` 的 Host 行。

重复执行是幂等的。想固定版本可在末尾加 `@`，例如：

```powershell
dsh plugin --profile web add @pipefactory/dsh-plugin-amp-picker@0.1.0
```

定版依赖仍是 registry spec，仍会参与插件页的版本比对。也可以打开 DSH Web GUI 的 **Plugins** 页面添加同一个 npm 包名。

安装后重启 `dsh web` 并刷新浏览器页面，然后在输入框草稿开头或空白后键入 `&`。

## 二、核对安装

```powershell
dsh --profile web --dump-config | Select-String -Context 1 'id: amp-picker'
```

应能看到：

```yaml
# == @pipefactory/dsh-plugin-amp-picker
- id: amp-picker
  name: '@pipefactory/dsh-plugin-amp-picker'
```

再确认 profile 的依赖来源是 registry 而不是本地链接或 tarball：

```powershell
(Get-Content "$env:USERPROFILE\.dsh\profiles\web\package.json" -Raw | ConvertFrom-Json).dependencies.'@pipefactory/dsh-plugin-amp-picker'
```

应输出类似 `^0.1.0`，而不是 `link:`、`file:` 或 Git 地址。只有 registry 依赖会出现在插件页的更新探测中。

## 三、更新

从 npm 安装的副本由 DSH 插件管理器更新，插件自身不发请求、不检查版本：

1. 打开侧栏 **Plugins**，页面打开或刷新时会向注册表比对版本；
2. 有新版本时，卡片或详情页出现「可更新」与「更新到 x.y.z」；
3. 确认更新后，插件管理器先停旧版再安装新版，安装失败会尝试恢复旧版。

首次发布只有 `0.1.0` 时不会出现更新按钮；需要注册表存在更高版本。若 profile 的 pnpm 启用了 `minimumReleaseAge`，新版本可能需要等年龄门槛通过，或按安装输出的提示加入 `minimumReleaseAgeExclude`。

也可以手动执行 `dsh plugin --profile web add @pipefactory/dsh-plugin-amp-picker@latest`。

## 四、本地 checkout 开发

改代码时可以把 checkout 的绝对路径交给 DSH：

```powershell
dsh plugin --profile web add D:\my-playground\dsh-plugin-amp-picker
```

profile 记录的是 `link:` 指向该目录，代码修改后重新加载即可；`link:` 和 Git 来源不参与版本探测，也不会被插件页提示更新。如果同一包名之前从 npm 装过，`link:` 会替换 registry 记录；调试结束请重新用 npm 包名安装：

```powershell
dsh plugin --profile web add @pipefactory/dsh-plugin-amp-picker@latest
```

本地验证：

```powershell
npm test
npm run check
npm pack --dry-run
```

`npm run check` 会核对包名与 `client.js` 的 `__ModuleLoader__.load` 模块 id 一致、bundle patch 指向作用域包名、公开导出与 locale/icon 资源有效。`prepack` 和 `prepublishOnly` 也会自动调用这些检查。

## 五、卸载

```powershell
dsh plugin --profile web remove @pipefactory/dsh-plugin-amp-picker
```

随后重启 `dsh web` 并刷新页面。插件不保存用户数据、不创建配置或存储目录，卸载后无需清理残留；它也不会修改或删除工作区文件。

## 六、常见问题

| 现象 | 处理 |
|---|---|
| `E404` 或 `No matching version found for @pipefactory/dsh-plugin-amp-picker` | 确认 profile 使用的 registry 是 npm 官方源或已同步的镜像：`npm view @pipefactory/dsh-plugin-amp-picker version` |
| 输入 `&` 没反应 | 确认当前是 Web GUI、插件行出现在 `--dump-config`，并刷新页面；`&` 必须由键盘在草稿开头或空白后输入，不能位于代码片段或粘贴文本中 |
| 升级或换名后 UI 整块消失 | 客户端模块 id 必须与 `package.json` 的 `name` 完全一致；运行 `npm run check` 检查 |
| 想从 checkout 切回 npm 更新链 | 重新执行 `dsh plugin --profile web add @pipefactory/dsh-plugin-amp-picker@latest`，再核对依赖值已变为 `^0.1.0` 形式 |

## 七、维护者发布

```powershell
npm whoami
npm test
npm run check
npm pack --dry-run
npm publish --access public
```

`publishConfig.access = "public"` 已写入 `package.json`；`prepublishOnly` 会重跑测试和包结构检查。发布后核对：

```powershell
npm view @pipefactory/dsh-plugin-amp-picker version dist-tags repository.url --json
```
