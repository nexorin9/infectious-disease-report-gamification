/**
 * 赛季管理器
 * 管理赛季的创建、查询、排名计算
 */

import { getDb } from '../db/index.js';
import type { Season, DeptRanking } from '../types/season.js';

/**
 * 根据日期获取对应的赛季
 * Q1: 1-3月, Q2: 4-6月, Q3: 7-9月, Q4: 10-12月
 */
export function getCurrentSeason(): Season | null {
    const db = getDb();
    const now = new Date();
    const month = now.getMonth() + 1;
    let quarter: number;

    if (month >= 1 && month <= 3) quarter = 1;
    else if (month >= 4 && month <= 6) quarter = 2;
    else if (month >= 7 && month <= 9) quarter = 3;
    else quarter = 4;

    const year = now.getFullYear();
    const seasonName = `Q${quarter} ${year}`;

    const stmt = db.prepare(`
        SELECT id, name, start_date, end_date, is_active
        FROM seasons
        WHERE name = ? AND is_active = 1
    `);
    const row = stmt.get(seasonName) as any;

    if (!row) return null;

    return {
        id: row.id,
        name: row.name,
        startDate: row.start_date,
        endDate: row.end_date,
        isActive: row.is_active === 1
    };
}

/**
 * 获取或创建当前赛季
 */
export function getOrCreateCurrentSeason(): Season {
    const db = getDb();
    const now = new Date();
    const month = now.getMonth() + 1;
    let quarter: number;

    if (month >= 1 && month <= 3) quarter = 1;
    else if (month >= 4 && month <= 6) quarter = 2;
    else if (month >= 7 && month <= 9) quarter = 3;
    else quarter = 4;

    const year = now.getFullYear();
    const seasonName = `Q${quarter} ${year}`;

    // 计算赛季起始和结束日期
    let startMonth: number;
    let endMonth: number;
    switch (quarter) {
        case 1: startMonth = 1; endMonth = 3; break;
        case 2: startMonth = 4; endMonth = 6; break;
        case 3: startMonth = 7; endMonth = 9; break;
        case 4: startMonth = 10; endMonth = 12; break;
        default: startMonth = 1; endMonth = 3; break;
    }

    const startDate = `${year}-${String(startMonth).padStart(2, '0')}-01`;
    const lastDayOfMonth = new Date(year, endMonth, 0).getDate();
    const endDate = `${year}-${String(endMonth).padStart(2, '0')}-${lastDayOfMonth}`;

    // 检查是否存在
    const existingStmt = db.prepare('SELECT id, name, start_date, end_date, is_active FROM seasons WHERE name = ?');
    const existing = existingStmt.get(seasonName) as any;

    if (existing) {
        return {
            id: existing.id,
            name: existing.name,
            startDate: existing.start_date,
            endDate: existing.end_date,
            isActive: existing.is_active === 1
        };
    }

    // 创建新赛季
    const insertStmt = db.prepare(`
        INSERT INTO seasons (name, start_date, end_date, is_active)
        VALUES (?, ?, ?, 1)
    `);
    const result = insertStmt.run(seasonName, startDate, endDate);

    return {
        id: result.lastInsertRowid as number,
        name: seasonName,
        startDate: startDate,
        endDate: endDate,
        isActive: true
    };
}

/**
 * 获取赛季信息
 */
export function getSeasonById(seasonId: number): Season | null {
    const db = getDb();
    const stmt = db.prepare('SELECT id, name, start_date, end_date, is_active FROM seasons WHERE id = ?');
    const row = stmt.get(seasonId) as any;

    if (!row) return null;

    return {
        id: row.id,
        name: row.name,
        startDate: row.start_date,
        endDate: row.end_date,
        isActive: row.is_active === 1
    };
}

/**
 * 获取科室在指定赛季的报告
 */
export function getSeasonReports(deptId: number, seasonId: number): any[] {
    const db = getDb();
    const season = getSeasonById(seasonId);
    if (!season) return [];

    const stmt = db.prepare(`
        SELECT id, dept_id, report_date, report_type, diagnosis_date, submit_date,
               complete_score, timely_score, norm_score, corrected_times, final_score,
               icd_code, diagnosis_name, is_late
        FROM reports
        WHERE dept_id = ? AND submit_date >= ? AND submit_date <= ?
        ORDER BY submit_date DESC
    `);

    return stmt.all(deptId, season.startDate, season.endDate);
}

/**
 * 计算科室在指定赛季的总分
 */
export function calculateSeasonScore(deptId: number, seasonId: number): number {
    const db = getDb();
    const season = getSeasonById(seasonId);
    if (!season) return 0;

    const stmt = db.prepare(`
        SELECT COALESCE(SUM(final_score), 0) as total
        FROM reports
        WHERE dept_id = ? AND submit_date >= ? AND submit_date <= ?
    `);

    const result = stmt.get(deptId, season.startDate, season.endDate) as any;
    return result?.total || 0;
}

/**
 * 获取赛季排名
 */
export function getSeasonRankings(seasonId: number): DeptRanking[] {
    const db = getDb();
    const season = getSeasonById(seasonId);
    if (!season) return [];

    // 获取所有科室及其赛季总分
    const stmt = db.prepare(`
        SELECT
            d.id as dept_id,
            d.name as dept_name,
            COALESCE(SUM(r.final_score), 0) as total_score,
            COUNT(r.id) as report_count
        FROM depts d
        LEFT JOIN reports r ON d.id = r.dept_id
            AND r.submit_date >= ? AND r.submit_date <= ?
        GROUP BY d.id, d.name
        ORDER BY total_score DESC
    `);

    const rows = stmt.all(season.startDate, season.endDate) as any[];

    // 计算排名和平均分
    let rank = 1;
    return rows.map(row => {
        const avgScore = row.report_count > 0 ? row.total_score / row.report_count : 0;
        const ranking: DeptRanking = {
            deptId: row.dept_id,
            deptName: row.dept_name,
            totalScore: row.total_score,
            rank: rank++,
            reportCount: row.report_count,
            avgScore: Math.round(avgScore * 100) / 100
        };
        return ranking;
    });
}

/**
 * 获取科室在赛季中的排名
 */
export function getDeptSeasonRank(deptId: number, seasonId: number): number {
    const rankings = getSeasonRankings(seasonId);
    const deptRanking = rankings.find(r => r.deptId === deptId);
    return deptRanking?.rank || 0;
}

/**
 * 检查赛季是否已结束
 */
export function isSeasonEnded(seasonId: number): boolean {
    const db = getDb();
    const season = getSeasonById(seasonId);
    if (!season) return true;

    const now = new Date();
    const endDate = new Date(season.endDate);
    return now > endDate;
}

/**
 * 获取所有赛季
 */
export function getAllSeasons(): Season[] {
    const db = getDb();
    const stmt = db.prepare('SELECT id, name, start_date, end_date, is_active FROM seasons ORDER BY start_date DESC');
    const rows = stmt.all() as any[];

    return rows.map(row => ({
        id: row.id,
        name: row.name,
        startDate: row.start_date,
        endDate: row.end_date,
        isActive: row.is_active === 1
    }));
}

/**
 * 获取当前赛季剩余天数
 */
export function getSeasonRemainingDays(seasonId: number): number {
    const db = getDb();
    const season = getSeasonById(seasonId);
    if (!season) return 0;

    const now = new Date();
    const endDate = new Date(season.endDate);
    const diffTime = endDate.getTime() - now.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return Math.max(0, diffDays);
}

/**
 * 获取科室在赛季中的详细统计数据
 */
export function getDeptSeasonStats(deptId: number, seasonId: number): {
    totalReports: number;
    avgScore: number;
    timelyRate: number;
    completeRate: number;
    normRate: number;
    totalScore: number;
} {
    const db = getDb();
    const season = getSeasonById(seasonId);
    if (!season) {
        return {
            totalReports: 0,
            avgScore: 0,
            timelyRate: 0,
            completeRate: 0,
            normRate: 0,
            totalScore: 0
        };
    }

    const stmt = db.prepare(`
        SELECT
            COUNT(*) as total,
            COALESCE(AVG(final_score), 0) as avg_score,
            COALESCE(AVG(timely_score), 0) as avg_timely,
            COALESCE(AVG(complete_score), 0) as avg_complete,
            COALESCE(AVG(norm_score), 0) as avg_norm,
            COALESCE(SUM(final_score), 0) as total_score
        FROM reports
        WHERE dept_id = ? AND submit_date >= ? AND submit_date <= ?
    `);

    const result = stmt.get(deptId, season.startDate, season.endDate) as any;

    return {
        totalReports: result.total || 0,
        avgScore: Math.round((result.avg_score || 0) * 100) / 100,
        timelyRate: Math.round((result.avg_timely || 0) * 100) / 100,
        completeRate: Math.round((result.avg_complete || 0) * 100) / 100,
        normRate: Math.round((result.avg_norm || 0) * 100) / 100,
        totalScore: result.total_score || 0
    };
}