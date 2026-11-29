# dsh-composer-resize

拖动输入框顶边自由调整高度，双击复位。

给 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（`dsh`）的 Web 界面用。
官方把草稿区高度封死在一个 CSS 变量上（默认 336px，约 14 行），写长文时不够用，
短草稿时又没法压矮。这个插件在卡片顶边放一条小横杠，按住就能拖。

## 行为

| 操作 | 效果 |
|---|---|
| 拖动横杠 | 上下调整输入框高度，范围 24px ~ 视口 80% |
| 双击横杠 | 恢复官方默认（撤掉所有覆盖） |
| 拖动时 | 横杠变成主题色，提示正在调整 |
| 刷新页面 | 记住上次拖出来的高度（localStorage） |
| 键盘 | 横杠可获得焦点：↑/↓ ±24px，Home 复位 |

高度是**恒定的**：空输入框也保持你设定的高度，不会因为内容少就缩回去。

## 实现

官方把高度约束在两层：

```css
/* ConversationRoot.module.css */
.composerSeat[data-composer-seat] { --dsh-composer-text-max-height: 336px; }

/* InputBar.module.css */
.InputBar .scroll { max-height: var(--dsh-composer-text-max-height); overflow-y: auto; }
```

只改这个变量是不够的——它只是**上限**，草稿很短时盒子本来就矮，调大上限没有任何
视觉变化。所以两处一起写：

```
seat 上的 --dsh-composer-text-max-height   → 内容变长后停住并滚动（官方契约）
[data-input-scroll] 元素的 min-height      → 内容很短时也撑到指定高度
```

`[data-input-scroll]` 是官方草稿滚动容器上的稳定标记（`DraftEditor.tsx`），
不依赖 CSS Modules 的哈希类名。写入的是 inline 样式，React 不管理这两个属性，不会互相覆盖。

把手挂在 `conversation.input.overlay` 槽位。官方给它的容器是：

```css
.overlayAnchor { position: absolute; inset: 0 0 auto; height: 0; }
```

一条压在 InputBar 顶边、零高度的绝对定位带——正是为「卡片内浮层」准备的，
所以不用猜布局，也不用碰别人的 DOM。

## 安装

```bash
pnpm add file:<本仓库路径>
```

包名 `dsh-composer-resize` 同时是 Loader 行的 `name`，浏览器半侧（`dsh.client`）
靠这一点挂到同一行上。装完重启 `dsh` 并刷新页面。

## 文件

```
dsh-composer-resize/
├─ package.json      dsh.bundle.patch + dsh.client
├─ cordis.patch.yml  一行 insert（name 必须是裸包名）
├─ index.js          Host 侧空实现——只为让 Loader 有行可挂
├─ client.js         全部逻辑：把手、拖拽、持久化
└─ LICENSE           MIT
```

`index.js` 是空的是有原因的：`dsh-client-modules` 只把浏览器半侧挂在
「说明符恰为裸包名」的 Loader 行上。没有这一行，`client.js` 根本不会被加载。

## 改的时候注意

| 改什么 | 怎么生效 |
|---|---|
| `client.js` | 升 `package.json` 的 version → 刷新页面 |
| `index.js` / patch | 重启 `dsh` |

单位是 px，不做百分比换算——用户拖的是像素，记的也该是像素。

`MIN` 必须**小于单行草稿的自然高度**（约 24px）。曾经设成 72，结果是第一次拖动
就把盒子撑到 72 并成为新的地板，再也拖不回去。

## License

MIT © 2026 Wizard_Aox
