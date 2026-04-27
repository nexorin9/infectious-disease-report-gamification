-- 传染病报告质量游戏化评分系统数据库 Schema

-- 科室表
CREATE TABLE IF NOT EXISTS depts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    dept_code TEXT NOT NULL UNIQUE,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);

-- 赛季表
CREATE TABLE IF NOT EXISTS seasons (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    is_active INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now'))
);

-- 成就定义表
CREATE TABLE IF NOT EXISTS achievement_definitions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    condition_json TEXT NOT NULL,
    icon TEXT,
    created_at TEXT DEFAULT (datetime('now'))
);

-- 科室成就表
CREATE TABLE IF NOT EXISTS dept_achievements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    dept_id INTEGER NOT NULL,
    achievement_id INTEGER NOT NULL,
    unlocked_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (dept_id) REFERENCES depts(id),
    FOREIGN KEY (achievement_id) REFERENCES achievement_definitions(id),
    UNIQUE(dept_id, achievement_id)
);

-- 挑战记录表
CREATE TABLE IF NOT EXISTS challenge_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    dept_id INTEGER NOT NULL,
    challenge_code TEXT NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT,
    status TEXT DEFAULT 'in_progress',
    earned_score INTEGER DEFAULT 0,
    FOREIGN KEY (dept_id) REFERENCES depts(id)
);

-- 报告记录表
CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    dept_id INTEGER NOT NULL,
    report_date TEXT NOT NULL,
    report_type TEXT NOT NULL,
    diagnosis_date TEXT NOT NULL,
    submit_date TEXT NOT NULL,
    complete_score REAL DEFAULT 0,
    timely_score REAL DEFAULT 0,
    norm_score REAL DEFAULT 0,
    corrected_times INTEGER DEFAULT 0,
    final_score REAL DEFAULT 0,
    icd_code TEXT,
    diagnosis_name TEXT,
    is_late INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (dept_id) REFERENCES depts(id)
);

-- 创建索引以提高查询性能
CREATE INDEX IF NOT EXISTS idx_reports_dept_id ON reports(dept_id);
CREATE INDEX IF NOT EXISTS idx_reports_submit_date ON reports(submit_date);
CREATE INDEX IF NOT EXISTS idx_reports_diagnosis_date ON reports(diagnosis_date);
CREATE INDEX IF NOT EXISTS idx_dept_achievements_dept_id ON dept_achievements(dept_id);
CREATE INDEX IF NOT EXISTS idx_challenge_records_dept_id ON challenge_records(dept_id);
CREATE INDEX IF NOT EXISTS idx_challenge_records_status ON challenge_records(status);