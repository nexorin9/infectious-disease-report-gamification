# 传染病报告质量游戏化评分系统

将传染病报告质量量化为「赛季积分制」：基础分+挑战加分+迟报扣分+成就徽章，生成「科室赛季报告卡」（含排名对比、数据趋势、改进建议），幽默但数据严肃，提升填报积极性而不靠「有罪推定」叙事。

## 功能特性

- **赛季积分制**：以自然季度为赛季周期，科室积分实时排行
- **四维评分**：时效分、完整分、规范分、订正分，加权计算综合得分
- **成就系统**：5个内置成就徽章（初学者、及时雨、完美主义、火眼金睛、常胜将军）
- **挑战任务**：周挑战、月挑战、连续挑战，完成可获额外加分
- **雷达图分析**：科室四维得分可视化雷达图
- **赛季报告卡**：含排名、数据趋势、改进建议的完整赛季总结
- **进度追踪**：实时积分、排名升降、本赛季剩余天数

## 技术栈

- 后端：TypeScript / Node.js / Express
- 前端：React + TypeScript + Vite + Recharts
- 数据库：SQLite (better-sqlite3)
- 评分引擎：自定义加权评分算法

## 项目结构

```
infectious-disease-report-gamification/
├── src/
│   ├── server.ts          # 后端主入口
│   ├── cli.ts             # CLI 入口
│   ├── db/                # 数据库相关
│   ├── engine/            # 评分引擎、成就、挑战、赛季
│   ├── api/               # REST API 路由
│   ├── import/            # CSV/JSON 导入
│   └── types/             # TypeScript 类型
├── frontend/              # React 前端
├── data/                  # 示例数据
└── package.json
```

## 安装

```bash
npm install
```

## 开发

```bash
# 启动后端 (nodemon 热重载)
npm run dev

# 启动前端 (Vite 开发服务器)
npm run dev:frontend

# 或分别安装依赖后启动
cd frontend && npm install && npm run dev
```

## 配置

创建 `.env` 文件：

```env
PORT=3001
DB_PATH=./data/reports.db
```

## 数据导入

### CSV 格式

```csv
科室名称,报告日期,传染病类型,诊断日期,上报日期,ICD编码,是否被订正（0/1）,订正次数
```

### CLI 导入

```bash
npm run cli import-csv -- ./data/sample_reports.csv
```

## API 列表

| 端点 | 方法 | 说明 |
|------|------|------|
| /api/depts | GET | 所有科室列表 |
| /api/depts/:id | GET | 科室详情（含汇总） |
| /api/reports | GET | 报告列表查询 |
| /api/seasons/current | GET | 当前赛季信息 |
| /api/seasons/current/rankings | GET | 当前赛季排名 |
| /api/achievements | GET | 所有成就定义 |
| /api/depts/:id/achievements | GET | 科室成就列表 |
| /api/challenges | GET | 所有挑战定义 |
| /api/depts/:id/challenges | GET | 科室挑战状态 |
| /api/depts/:id/report-card | GET | 赛季报告卡 |
| /api/depts/:id/progress | GET | 赛季进度数据 |

## 评分规则

| 维度 | 规则 |
|------|------|
| 时效分 (40%) | <24h=100分, 24-48h=80分, 48-72h=60分, >72h=0分 |
| 完整分 (30%) | 100 - (缺失字段数/总字段数×100) |
| 规范分 (20%) | ICD编码匹配=100，不匹配=50 |
| 订正分 (10%) | 无订正=100，每次订正扣20 |

最终分 = 时效分×0.4 + 完整分×0.3 + 规范分×0.2 + 订正分×0.1

## 成就列表

| 成就 | 描述 | 解锁条件 |
|------|------|----------|
| 初学者 | 首次上报 | 完成首次报告提交 |
| 及时雨 | 连续7天零迟报 | 连续7天时效分100 |
| 完美主义 | 单月完整率100% | 单月所有报告完整分100 |
| 火眼金睛 | 发现并纠正自己错误 | 主动订正≥3次 |
| 常胜将军 | 连续3月排名前3 | 连续3个赛季Top3 |

## 挑战系统

| 挑战 | 奖励 | 条件 |
|------|------|------|
| 本周零迟报 | +50分 | 当周所有报告时效分100 |
| 本月完整王 | +100分 | 当月完整率100% |
| 连续30天高质量 | +200分 | 连续30天综合分≥90 |

## License

MIT

---

## 支持作者

如果您觉得这个项目对您有帮助，欢迎打赏支持！
Wechat:gdgdmp
![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| 币种 | 地址 |
|------|------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |