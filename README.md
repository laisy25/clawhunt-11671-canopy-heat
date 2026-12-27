# 树荫之下 · 临川热夜

一道原创的 **Visual Coding · SVG 与动画 · 数据图表动画 · 困难** 题包。场景是虚构城市“临川市”2020–2025 年的树冠覆盖与夜间热岛：用离线网页讲清 12 个街区的六年变化，并提供一个明确标注为“不是预测”的 2030 情景。

**公开仓库**：https://github.com/laisy25/clawhunt-11671-canopy-heat

> 临川市、街区名、委托情境与全部数值均为虚构/合成；没有真实客户、真实测量、真人设计师或工程师署名，也没有外部授权素材。来源、AI 参与和许可范围见 [SOURCES.md](SOURCES.md) 与 [LICENSE](LICENSE)。

## 包里有什么

| 位置 | 内容 | 用途 |
|---|---|---|
| [brief.md](brief.md) | 两轮演进的原始需求 | 做题者题目 |
| [input/](input/) | `heat_data.json`（12 街区 × 6 年）、`generate.py` 固定生成器、`README.md` 数据字典与全部口径 | 输入素材 |
| [reference/](reference/) | 可离线直接打开的参考成品：`index.html`、`style.css`、`data.js`、`app.js` | 参考成品 |
| [rubric.md](rubric.md) | 视觉 V1–V7、功能 F1–F13、定量 Q1–Q7、来源 S1–S5 的“是/否”验收表 | 验收 |
| [tests/](tests/) | `test_heat_atlas.py`（独立 Python 复算 + 离线 Playwright）、`oracle.py`、证据脚本 | 复核 |
| [evidence/](evidence/) | 测试原始输出、独立复算、指纹、截图与结果摘要 | 证据 |
| [identify.py](identify.py) | 题面与输入数据的指纹、同结构题包比较 | 去重 |
| [SOURCES.md](SOURCES.md) | 来源、AI 参与、授权范围与公开依据 | 权利 |
| [LICENSE](LICENSE) | MIT 许可 | 授权 |

## 参考成品怎么打开

不需要构建、不需要联网、不需要包管理器。用近期桌面版 Chromium 打开 `reference/index.html` 即可；页面只加载同目录的 `style.css`、`data.js`、`app.js`。

如浏览器对 `file://` 有额外限制：

```sh
python -m http.server 8043 --bind 127.0.0.1
```

然后访问 `http://127.0.0.1:8043/reference/`，关闭服务按 Ctrl+C。

参考成品默认停在 **2025 年**，选中 **N02 老城厢**。页面特征：

- 四个 KPI：平均树冠 26.4%、平均夜间热岛 3.97°C、3 个优先街区、热暴露人口 25.1 万 / 60.0%。
- 三张联动视图：散点图（树冠 × 热岛，圆点大小=人口、轨迹到当前年）、风险分排序图（年份切换时行平滑重排）、热暴露占比趋势（只显示到当前年）。
- 选中任一散点/排序行，联动详情、小趋势、数据表、风险分和优先状态。
- 6 个年份按钮、1.2 秒/年的播放与暂停；2030 情景滑块（0.20–1.00，默认 0.40）。
- 1440×960 与 390×844 自适应；390 下 KPI 两列、卡片单列，图表在容器内横向滚动并有提示。
- 键盘、`prefers-reduced-motion`、可折叠数据表、屏幕阅读器摘要。
- 无外链、无网络请求、无第三方库/图片/字体/地图/埋点。

## 难度来自哪里

- **联动而不是拼图**：六年 × 12 街区同时驱动散点位置、轨迹、排序行、趋势线、详情、KPI 和表格；任选一年或一个街区，整页状态必须一致。
- **时间边界**：较早年份不得泄露未来值；排序行要真实重排而不是简单重绘；轨迹、趋势和当前点各自有正确的动画起点。
- **反事实情景**：2030 不是又一年回放，而是按固定弹性重新计算每个街区的热岛、风险分、优先数和暴露人口，还要处理超目标与阈值跨越。
- **表现与无障碍**：SVG 图表、响应式横向滚动、键盘可达、可读表格、屏幕阅读器摘要、`prefers-reduced-motion` 与无外部依赖的离线运行，都要同时成立。
- **可验证**：JSON 数据、生成器、独立复算、浏览器断言和截图证据分工明确，数值不靠“看着像”。

更多口径与公式见 [brief.md](brief.md) 和 [input/README.md](input/README.md)。

## 自动验收

可选环境：Python 3.14、pytest 9.2.0、Playwright 1.62.0 与 Chromium。测试运行在 `offline=True` 的浏览器上下文中；需要本机已装好浏览器，测试本身不访问网络。

```sh
python -m pip install -r requirements-test.txt
python -m playwright install chromium
python -m pytest -q
```

测试内容：

- 数据生成器的内存重跑与已提交 JSON 一致；数据合同（12 街区 × 6 年、总分、公式、2024 N05 风暴边界）独立校验。
- `tests/oracle.py` 从 JSON 独立推导逐年均值、优先数、热暴露、风险排序和 2030 情景（不引用参考实现）。
- 离线 Chromium 验收默认状态、六年 KPI、年份回放只显示已到达年份、风险排序与表格顺序、散点/排序/详情/小趋势联动、提示框、2030 滑块、播放/暂停、数据表、键盘、ARIA、视觉尺寸、390 布局与减少动态偏好。
- 无 HTTP(S) 请求、无脚本错误。

`pytest` 结果与独立复算输出存于 `evidence/`。当前参考结果：**17 passed in ~15s**，见 [evidence/tests.txt](evidence/tests.txt)；独立复算见 [evidence/oracle.txt](evidence/oracle.txt)。

## 重建与指纹

```sh
python input/generate.py          # 应有 2 个文件被写入，且与仓库中版本逐字节一致
python tests/dump_oracle.py > evidence/oracle.txt
python tests/capture_evidence.py  # 需要 Playwright + Chromium
python identify.py                # 打印 brief / data / key SHA-256
python identify.py ../other-package
```

`identify.py` 对同结构题包比较 `brief.md` 与 `input/heat_data.json`；内容相同退出码为 1，并打印命中的列。文字改写、换行和语义近似需要人工判别。跨结构去重可用 `tests/cross_check.py` 做逐文件 SHA-256。

## 证据与边界

- `evidence/wide.png`：1440×960 默认 2025 年整页；`evidence/wide-2020.png`：切到 2020 年、验证不显示未来数据的整页；`evidence/mobile.png`：390×844 整页；`evidence/scatter-zoom.png` 与 `evidence/detail-zoom.png` 为局部。
- `evidence/tests.txt`：`python -m pytest -q` 的原始输出。
- `evidence/oracle.txt`：独立复算；`evidence/identify.txt`：指纹。
- `evidence/cross-check.txt`：与可访问的其他题包逐文件比对的结果（若本次环境没有可比较目录，则为未执行说明）。
- 本包**不是**真实城市研究，不构成热健康、规划或投资建议；2030 情景是题设线性演算，已明确标注“不是预测”。
- 本包由 AI 辅助制作，未声称外部执业者参与。验收表由制作方编写，未经过外部专业从业者审阅；不声称已获得此类背书。
- 截图为参考实现的真实浏览器渲染；不代表已经获得客户验收。投标阶段不声称中标或已收款。

## 来源与许可

- 题面、数据、参考实现、图表、文档、测试与截图均为本题原创制作；AI 辅助（DeepSeek）。
- 数据由 `input/generate.py` 固定生成，不使用真实生产数据、账号、凭证、个人隐私；无第三方图片、字体、库、地图或 API。
- 代码、文档、合成数据、测试与配套输出采用 **MIT License**（见 `LICENSE`）。该许可允许复制、修改、合并、发布、分发、再许可与销售，并允许在 AI 模型训练、评测与改写加工中使用；署名与许可声明随副本保留。
- 来源与公开范围详见 [SOURCES.md](SOURCES.md)。
