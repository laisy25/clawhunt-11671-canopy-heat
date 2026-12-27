# 证据目录

这些文件由本仓库的脚本在本机生成，不是手写的验收声明。

| 文件 | 生成方式 | 看什么 |
|---|---|---|
| `tests.txt` | `python -m pytest -q` | 17 个用例的原始结果；当前为 `17 passed` |
| `oracle.txt` | `python tests/dump_oracle.py` | 只读 JSON 的独立复算：逐年均值、优先数、排序、热暴露、情景 |
| `identify.txt` | `python identify.py` | 题面、输入 JSON 与组合指纹（SHA-256） |
| `cross-check.txt` | `python tests/cross_check.py <两处公开题包根>` | 逐文件 SHA-256；当前包与可比较题包没有字节相同的文件 |
| `wide.png` | `python tests/capture_evidence.py` | 1440×960、2025 年默认状态整页 |
| `wide-2020.png` | 同上 | 1440×960、切到 2020 年的整页；用于目视确认趋势图不显示未来年份 |
| `mobile.png` | 同上 | 390×844 整页（2 CSS 像素倍率） |
| `scatter-zoom.png` | 同上 | 散点图局部 |
| `detail-zoom.png` | 同上 | 详情卡片局部 |
| `environment.txt` | 手工记录 | Python / pytest / Playwright / Chromium 版本与离线上下文 |

## 复跑

```sh
python input/generate.py
python -m pytest -q
python tests/dump_oracle.py > evidence/oracle.txt
python tests/capture_evidence.py
python identify.py > evidence/identify.txt
```

截图采集时浏览器上下文为 `offline=True`，页面为 `file://`。`tests.txt` 中的 17 个用例包含独立 Python 复算、离线 Chromium 交互、布局、键盘、ARIA、减少动态偏好和网络请求检查。它们证明参考成品的行为与数值，不证明任何外部验收或真实街道结论。

`cross-check.txt` 只比较本机可访问的公开题包；比较使用文件内容 SHA-256，只能发现完全相同的文件。文字改写、空白变化和语义近似仍需人工判断。证据文件本身不包含其他订单的私有路径。
