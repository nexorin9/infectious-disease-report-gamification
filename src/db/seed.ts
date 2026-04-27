import { getDb } from './index.js';

// 示例科室数据
const sampleDepts = [
    { name: '感染科', dept_code: 'INF001' },
    { name: '呼吸内科', dept_code: 'RESP002' },
    { name: '消化内科', dept_code: 'GI003' },
    { name: '儿科', dept_code: 'PED004' },
    { name: '急诊科', dept_code: 'ER005' },
    { name: '重症医学科', dept_code: 'ICU006' },
    { name: '发热门诊', dept_code: 'FEVER007' },
    { name: '皮肤科', dept_code: 'DER008' },
    { name: '血液科', dept_code: 'HEM009' },
    { name: '肾内科', dept_code: 'NEP010' },
];

// 成就定义
const achievementDefinitions = [
    {
        code: 'BEGINNER',
        name: '初学者',
        description: '首次上报传染病报告',
        condition_json: JSON.stringify({ type: 'first_report' }),
        icon: '🎖️',
    },
    {
        code: 'TIMELY_REPORTER',
        name: '及时雨',
        description: '连续7天零迟报',
        condition_json: JSON.stringify({ type: 'streak_days', days: 7 }),
        icon: '⏰',
    },
    {
        code: 'PERFECTIONIST',
        name: '完美主义',
        description: '单月完整率100%',
        condition_json: JSON.stringify({ type: 'monthly_complete_rate', rate: 100 }),
        icon: '💎',
    },
    {
        code: 'SELF_CORRECTOR',
        name: '火眼金睛',
        description: '发现并纠正自己的错误',
        condition_json: JSON.stringify({ type: 'self_correction', count: 1 }),
        icon: '🔍',
    },
    {
        code: 'CHAMPION',
        name: '常胜将军',
        description: '连续3个月排名前3',
        condition_json: JSON.stringify({ type: 'consecutive_top3', months: 3 }),
        icon: '🏆',
    },
];

// 挑战定义
const challengeDefinitions = [
    {
        code: 'weekly_zero_late',
        name: '本周零迟报',
        description: '本周内所有报告均在24小时内上报',
        condition_json: JSON.stringify({ type: 'week_zero_late' }),
        icon: '📅',
    },
    {
        code: 'monthly_full_complete',
        name: '本月完整率100%',
        description: '本月内所有报告的完整分均为100',
        condition_json: JSON.stringify({ type: 'monthly_full_complete' }),
        icon: '📋',
    },
    {
        code: 'streak_30',
        name: '连续30天高质量',
        description: '连续30天报告得分超过90分',
        condition_json: JSON.stringify({ type: 'streak_high_score', days: 30, min_score: 90 }),
        icon: '🔥',
    },
];

export function seedDatabase(): void {
    const db = getDb();

    // 插入科室数据
    const insertDept = db.prepare(
        'INSERT OR IGNORE INTO depts (name, dept_code) VALUES (?, ?)'
    );

    for (const dept of sampleDepts) {
        insertDept.run(dept.name, dept.dept_code);
    }
    console.log(`已插入 ${sampleDepts.length} 个科室`);

    // 插入成就定义
    const insertAchievement = db.prepare(
        'INSERT OR IGNORE INTO achievement_definitions (code, name, description, condition_json, icon) VALUES (?, ?, ?, ?, ?)'
    );

    for (const achievement of achievementDefinitions) {
        insertAchievement.run(
            achievement.code,
            achievement.name,
            achievement.description,
            achievement.condition_json,
            achievement.icon
        );
    }
    console.log(`已插入 ${achievementDefinitions.length} 个成就定义`);

    // 插入挑战定义（存储在成就定义表中，挑战通过特定标识区分）
    const insertChallenge = db.prepare(
        'INSERT OR IGNORE INTO achievement_definitions (code, name, description, condition_json, icon) VALUES (?, ?, ?, ?, ?)'
    );

    for (const challenge of challengeDefinitions) {
        insertChallenge.run(
            challenge.code,
            challenge.name,
            challenge.description,
            challenge.condition_json,
            challenge.icon
        );
    }
    console.log(`已插入 ${challengeDefinitions.length} 个挑战定义`);

    console.log('数据库种子数据插入完成');
}

export function seedCurrentSeason(): void {
    const db = getDb();
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();

    // 计算当前季度
    const quarter = Math.floor(month / 3) + 1;
    const seasonName = `Q${quarter} ${year}`;

    // 季度的开始和结束月份
    const startMonth = quarter * 3 - 3;
    const endMonth = quarter * 3 - 1;

    const startDate = `${year}-${String(startMonth + 1).padStart(2, '0')}-01`;
    const lastDay = new Date(year, endMonth + 1, 0).getDate();
    const endDate = `${year}-${String(endMonth + 1).padStart(2, '0')}-${lastDay}`;

    // 检查当前赛季是否已存在
    const existing = db.prepare(
        'SELECT id FROM seasons WHERE name = ?'
    ).get(seasonName);

    if (!existing) {
        // 将所有赛季设为非活跃
        db.prepare('UPDATE seasons SET is_active = 0').run();

        // 创建新赛季
        db.prepare(
            'INSERT INTO seasons (name, start_date, end_date, is_active) VALUES (?, ?, ?, 1)'
        ).run(seasonName, startDate, endDate);

        console.log(`已创建赛季: ${seasonName} (${startDate} ~ ${endDate})`);
    } else {
        console.log(`当前赛季已存在: ${seasonName}`);
    }
}

export { sampleDepts, achievementDefinitions, challengeDefinitions };
