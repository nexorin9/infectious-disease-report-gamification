# Infectious Disease Report Gamification Scoring System

Quantize infectious disease report quality into a "Season Points System": base score + challenge bonus + late penalty + achievement badges, generating a "Department Season Report Card" (including ranking comparison, data trends, improvement suggestions) — humorous but data-serious, improving filing enthusiasm without relying on a "guilty presumption" narrative.

## Features

- **Season Points System**: Natural quarter as season cycle, department points ranked in real-time
- **Four-Dimensional Scoring**: Timeliness, completeness, standardization, correction — weighted composite score
- **Achievement System**: 5 built-in achievement badges (Beginner, Rainmaker, Perfectionist, Eagle Eye, Champion)
- **Challenge Tasks**: Weekly, monthly, and streak challenges for extra bonus points
- **Radar Chart Analysis**: Department four-dimensional score visualization radar chart
- **Season Report Card**: Complete season summary with ranking, data trends, and improvement suggestions
- **Progress Tracking**: Real-time points, ranking changes, remaining days in season

## Tech Stack

- Backend: TypeScript / Node.js / Express
- Frontend: React + TypeScript + Vite + Recharts
- Database: SQLite (better-sqlite3)
- Scoring Engine: Custom weighted scoring algorithm

## Project Structure

```
infectious-disease-report-gamification/
├── src/
│   ├── server.ts          # Backend entry point
│   ├── cli.ts              # CLI entry point
│   ├── db/                 # Database related
│   ├── engine/             # Scoring engine, achievements, challenges, seasons
│   ├── api/                # REST API routes
│   ├── import/             # CSV/JSON import
│   └── types/              # TypeScript types
├── frontend/               # React frontend
├── data/                   # Sample data
└── package.json
```

## Installation

```bash
npm install
```

## Development

```bash
# Start backend (nodemon hot reload)
npm run dev

# Start frontend (Vite dev server)
npm run dev:frontend

# Or install dependencies separately and start
cd frontend && npm install && npm run dev
```

## Configuration

Create a `.env` file:

```env
PORT=3001
DB_PATH=./data/reports.db
```

## Data Import

### CSV Format

```csv
Department Name,Report Date,Infectious Disease Type,Diagnosis Date,Submission Date,ICD Code,Corrected (0/1),Correction Count
```

### CLI Import

```bash
npm run cli import-csv -- ./data/sample_reports.csv
```

## API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| /api/depts | GET | List all departments |
| /api/depts/:id | GET | Department details (with summary) |
| /api/reports | GET | Report list query |
| /api/seasons/current | GET | Current season info |
| /api/seasons/current/rankings | GET | Current season rankings |
| /api/achievements | GET | All achievement definitions |
| /api/depts/:id/achievements | GET | Department achievement list |
| /api/challenges | GET | All challenge definitions |
| /api/depts/:id/challenges | GET | Department challenge status |
| /api/depts/:id/report-card | GET | Season report card |
| /api/depts/:id/progress | GET | Season progress data |

## Scoring Rules

| Dimension | Rule |
|-----------|------|
| Timeliness (40%) | <24h=100pts, 24-48h=80pts, 48-72h=60pts, >72h=0pts |
| Completeness (30%) | 100 - (missing fields / total fields × 100) |
| Standardization (20%) | ICD code match=100, mismatch=50 |
| Correction (10%) | No correction=100, each correction -20 |

Final Score = Timeliness×0.4 + Completeness×0.3 + Standardization×0.2 + Correction×0.1

## Achievement List

| Achievement | Description | Unlock Condition |
|------------|-------------|------------------|
| Beginner | First submission | Complete first report submission |
| Rainmaker | 7 consecutive days zero late | 7 consecutive days with timeliness score 100 |
| Perfectionist | 100% completeness for single month | All reports in a month with completeness score 100 |
| Eagle Eye | Discover and correct your own errors | Active correction ≥3 times |
| Champion | Top 3 ranking for 3 consecutive months | Top 3 in 3 consecutive seasons |

## Challenge System

| Challenge | Reward | Condition |
|-----------|--------|-----------|
| Zero late this week | +50pts | All reports this week with timeliness score 100 |
| Completeness king this month | +100pts | 100% completeness for the month |
| 30-day high quality streak | +200pts | 30 consecutive days with composite score ≥90 |

## License

MIT

---

## Support the Author

If you find this project helpful, feel free to buy me a coffee! ☕

![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| Chain | Address |
|-------|---------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
