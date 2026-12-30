# Pole Party 方程式派对

中文、本地 1–4 人回合制赛车经营桌游。双击 `index.html` 即可离线游玩，无需服务器或构建。请保留完整目录结构。游戏数值、场景及事件是娱乐模拟，并非官方产品或实时遥测。

## 在另一台电脑继续开发

1. 安装 Git，克隆本仓库。在 Codex 打开包含 `index.html` 的 PoleParty 文件夹。
2. 开工先确认 `git status`，工作区干净时执行 `git pull --ff-only`。
3. 完成工作后测试、提交，再执行 `git push`。换电脑前确认推送成功。不要提交密码、令牌或个人存档。

Git 同步代码和素材，不同步聊天记录、未提交的本地编辑或游戏进度。游戏用浏览器 localStorage 的 `pole-party-1` 键保存本机赛季；更换设备、浏览器或文件路径可能会读到不同存档。

## 开发导航

- `app.js`：赛季、存档兼容、积分、换人入口、页面渲染和点击分发。
- `board.js`、`board.css`：赛前棋盘与事件牌。每队一回合，然后按赛历前进。
- `garage.js`、`garage.css`：车手市场、原型、研发装配、车队性能和分站复盘。
- `weekend.js`、`qualifying.js`、`race.js`：练习与天气、排位、逐段计时和冲线。
- `circuit.js`、`circuit.css`、`data.js`：共用赛道坐标、镜头、车队与车手数据。保持原有主界面布局。动画帧只呈现状态，不应影响掷骰。
- `podium.js`：颁奖台与本地头像。应用以普通脚本按 index.html 的顺序加载。
- `PIT_TIMING.md`：进站模拟的基准与限制。

## 验证

安装 Node.js 和 Microsoft Edge，在项目根目录运行：

```sh
npm install --no-save --no-package-lock playwright-core
node tests/season.cjs
```

测试使用隔离的无头浏览器，不会修改玩家存档。也可设置环境变量 `BROWSER_CHANNEL=chrome` 使用已安装的 Chrome。

## 数据与素材

赛道轮廓来源及许可见 [赛道署名](assets/tracks/ATTRIBUTION.md)。以 [OpenF1](https://openf1.org/) 的场地编号及 [MultiViewer](https://api.multiviewer.app/api/v1/circuits/49/2025) 的 2025 年圈迹核对 23 站的方向与主直道；[马德里](https://www.madring.com/en/circuit) 按赛道说明近似定位。地图使用轮廓归一化后的近似位置，不是精确发车格。[上海 FIA 赛道图](https://www.fia.com/system/files/decision-document/2026_chinese_grand_prix_-_competition_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_battery_containment_area_and_red_zone.pdf#page=2) 的分段里程为 1430、1569、2452 米。其余站按三等分估算，维修通道和周围景物均为示意。

Three.js、Lucide、旗帜与字体的许可说明随 `assets/grid` 一并分发。车手形象为游戏美术，不使用车手照片。
