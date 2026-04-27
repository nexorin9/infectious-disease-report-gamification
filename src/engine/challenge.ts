/**
 * 挑战系统
 * 内置挑战：weekly_zero_late、monthly_full_complete、streak_30
 */

import { getDb } from '../db/index.js';
import type {
  ChallengeDefinition,
  ChallengeStatus,
  ChallengeRecord,
  ChallengeProgress,
} from '../types/challenge.js';

// 内置挑战定义
export const BUILT_IN_CHALLENGES: ChallengeDefinition[] = [
  {
    code: 'weekly_zero_late',
    name: '本周零迟报',
    description: '本周内所有报告均无迟报，即可获得奖励分',
    rewardScore: 50,
    condition: {
      type: 'weekly_zero_late',
      params: {
        weekDays: 7,
        threshold: 0, // 迟报数为0
      },
    },
    icon: 'clock',
  },
  {
    code: 'monthly_full_complete',
    name: '本月完整率100%',
    description: '本月内所有报告的完整率达到100%，即可获得奖励分',
    rewardScore: 100,
    condition: {
      type: 'monthly_full_complete',
      params: {
        monthDays: 30,
        completeRate: 100,
      },
    },
    icon: 'check-circle',
  },
  {
    code: 'streak_30',
    name: '连续30天高质量报告',
    description: '连续30天每日报告得分均达到80分以上',
    rewardScore: 200,
    condition: {
      type: 'streak_30',
      params: {
        streakDays: 30,
        minDailyScore: 80,
      },
    },
    icon: 'flame',
  },
];

/**
 * 获取所有挑战定义
 */
export function getAllChallengeDefinitions(): ChallengeDefinition[] {
  return [...BUILT_IN_CHALLENGES];
}

/**
 * 根据挑战代码获取挑战定义
 */
export function getChallengeDefinition(code: string): ChallengeDefinition | undefined {
  return BUILT_IN_CHALLENGES.find((c) => c.code === code);
}

/**
 * 检查挑战是否已解锁/完成
 */
export function isChallengeUnlocked(deptId: number, challengeCode: string): boolean {
  const db = getDb();
  const record = db
    .prepare(
      `SELECT status FROM challenge_records
       WHERE dept_id = ? AND challenge_code = ?
       ORDER BY id DESC LIMIT 1`
    )
    .get(deptId, challengeCode) as { status: ChallengeStatus } | undefined;

  return record?.status === 'completed';
}

/**
 * 获取科室的挑战记录
 */
export function getDeptChallengeRecord(
  deptId: number,
  challengeCode: string
): ChallengeRecord | undefined {
  const db = getDb();
  const record = db
    .prepare(
      `SELECT id, dept_id, challenge_code, start_date, end_date, status, earned_score
       FROM challenge_records
       WHERE dept_id = ? AND challenge_code = ?
       ORDER BY id DESC LIMIT 1`
    )
    .get(deptId, challengeCode) as
    | {
        id: number;
        dept_id: number;
        challenge_code: string;
        start_date: string;
        end_date: string | null;
        status: string;
        earned_score: number;
      }
    | undefined;

  if (!record) return undefined;

  return {
    id: record.id,
    deptId: record.dept_id,
    challengeCode: record.challenge_code,
    startDate: record.start_date,
    endDate: record.end_date ?? undefined,
    status: record.status as ChallengeStatus,
    earnedScore: record.earned_score,
  };
}

/**
 * 获取科室挑战状态
 */
export function getChallengeStatus(
  deptId: number,
  challengeCode: string
): ChallengeStatus {
  const record = getDeptChallengeRecord(deptId, challengeCode);
  if (!record) return 'locked';

  // 如果已完成，返回completed
  if (record.status === 'completed') return 'completed';

  // 检查当前进度，判断是否可完成
  const progress = evaluateChallengeProgress(deptId, challengeCode);
  if (progress >= 100) return 'completed';

  // 如果已开始但未完成，返回in_progress
  if (record.status === 'in_progress') return 'in_progress';

  return 'locked';
}

/**
 * 评估挑战完成进度 (0-100)
 */
export function evaluateChallengeProgress(deptId: number, challengeCode: string): number {
  const challenge = getChallengeDefinition(challengeCode);
  if (!challenge) return 0;

  switch (challenge.condition.type) {
    case 'weekly_zero_late':
      return evaluateWeeklyZeroLateProgress(deptId, challenge);
    case 'monthly_full_complete':
      return evaluateMonthlyFullCompleteProgress(deptId, challenge);
    case 'streak_30':
      return evaluateStreak30Progress(deptId, challenge);
    default:
      return 0;
  }
}

/**
 * 评估本周零迟报进度
 */
function evaluateWeeklyZeroLateProgress(
  deptId: number,
  challenge: ChallengeDefinition
): number {
  const db = getDb();
  const now = new Date();
  const weekStart = new Date(now);
  weekStart.setDate(now.getDate() - now.getDay()); // 本周日开始
  weekStart.setHours(0, 0, 0, 0);

  const weekStartStr = weekStart.toISOString().split('T')[0];

  // 查询本周迟报数
  const result = db
    .prepare(
      `SELECT COUNT(*) as late_count FROM reports
       WHERE dept_id = ? AND submit_date >= ? AND is_late = 1`
    )
    .get(deptId, weekStartStr) as { late_count: number };

  const lateCount = result.late_count;
  const threshold = (challenge.condition.params?.threshold as number) ?? 0;

  if (lateCount === 0) return 100;
  if (lateCount <= 2) return 50; // 容忍2次以内
  return Math.max(0, 100 - lateCount * 10);
}

/**
 * 评估本月完整率100%进度
 */
function evaluateMonthlyFullCompleteProgress(
  deptId: number,
  challenge: ChallengeDefinition
): number {
  const db = getDb();
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthStartStr = monthStart.toISOString().split('T')[0];

  // 查询本月报告的完整率
  const result = db
    .prepare(
      `SELECT
         COUNT(*) as total_count,
         SUM(CASE WHEN complete_score >= 100 THEN 1 ELSE 0 END) as full_count
       FROM reports
       WHERE dept_id = ? AND submit_date >= ?`
    )
    .get(deptId, monthStartStr) as { total_count: number; full_count: number };

  if (result.total_count === 0) return 0;

  const completeRate = (result.full_count / result.total_count) * 100;
  return Math.round(completeRate);
}

/**
 * 评估连续30天高质量报告进度
 */
function evaluateStreak30Progress(
  deptId: number,
  challenge: ChallengeDefinition
): number {
  const db = getDb();
  const minDailyScore = (challenge.condition.params?.minDailyScore as number) ?? 80;
  const streakDays = (challenge.condition.params?.streakDays as number) ?? 30;

  // 查询最近报告，按日期分组计算每日最低分
  const result = db
    .prepare(
      `SELECT
         submit_date,
         MIN(final_score) as min_daily_score
       FROM reports
       WHERE dept_id = ?
       GROUP BY submit_date
       ORDER BY submit_date DESC
       LIMIT ?`
    )
    .all(deptId, streakDays) as { submit_date: string; min_daily_score: number }[];

  if (result.length === 0) return 0;

  // 计算连续达到标准的日数
  let streakCount = 0;
  for (const row of result) {
    if (row.min_daily_score >= minDailyScore) {
      streakCount++;
    } else {
      break;
    }
  }

  return Math.round((streakCount / streakDays) * 100);
}

/**
 * 解锁挑战
 */
export function unlockChallenge(deptId: number, challengeCode: string): boolean {
  const db = getDb();
  const challenge = getChallengeDefinition(challengeCode);
  if (!challenge) return false;

  // 检查是否已完成
  if (isChallengeUnlocked(deptId, challengeCode)) return false;

  // 创建或更新挑战记录
  const existingRecord = getDeptChallengeRecord(deptId, challengeCode);
  const now = new Date().toISOString().split('T')[0];

  if (existingRecord) {
    // 更新状态为进行中
    db.prepare(
      `UPDATE challenge_records
       SET status = 'in_progress', start_date = COALESCE(start_date, ?)
       WHERE dept_id = ? AND challenge_code = ?`
    ).run(now, deptId, challengeCode);
  } else {
    // 创建新记录
    db.prepare(
      `INSERT INTO challenge_records (dept_id, challenge_code, start_date, status, earned_score)
       VALUES (?, ?, ?, 'in_progress', 0)`
    ).run(deptId, challengeCode, now);
  }

  return true;
}

/**
 * 完成挑战并发放奖励
 */
function completeChallenge(deptId: number, challengeCode: string): boolean {
  const db = getDb();
  const challenge = getChallengeDefinition(challengeCode);
  if (!challenge) return false;

  const now = new Date().toISOString().split('T')[0];

  const result = db.prepare(
    `UPDATE challenge_records
     SET status = 'completed', end_date = ?, earned_score = ?
     WHERE dept_id = ? AND challenge_code = ? AND status = 'in_progress'`
  ).run(now, challenge.rewardScore, deptId, challengeCode);

  return result.changes > 0;
}

/**
 * 评估并尝试完成挑战
 */
export function evaluateChallengeCompletion(
  deptId: number,
  challengeCode: string
): number {
  const progress = evaluateChallengeProgress(deptId, challengeCode);
  const challenge = getChallengeDefinition(challengeCode);
  if (!challenge) return 0;

  // 进度达到100%时完成挑战
  if (progress >= 100) {
    // 如果还未开始，先解锁
    const status = getChallengeStatus(deptId, challengeCode);
    if (status === 'locked') {
      unlockChallenge(deptId, challengeCode);
    }

    const completed = completeChallenge(deptId, challengeCode);
    if (completed) {
      return challenge.rewardScore;
    }
  }

  return 0;
}

/**
 * 获取科室所有挑战的进度
 */
export function getDeptChallengeProgress(deptId: number): ChallengeProgress[] {
  const progressList: ChallengeProgress[] = [];

  for (const challenge of BUILT_IN_CHALLENGES) {
    const record = getDeptChallengeRecord(deptId, challenge.code);
    const progress = evaluateChallengeProgress(deptId, challenge.code);
    const status = getChallengeStatus(deptId, challenge.code);

    progressList.push({
      challengeCode: challenge.code,
      status,
      progress: Math.min(progress, 100),
      earnedScore: record?.earnedScore ?? 0,
      startDate: record?.startDate,
      endDate: record?.endDate,
    });
  }

  return progressList;
}

/**
 * 评估科室所有挑战（用于报告提交后调用）
 */
export function evaluateAllChallenges(deptId: number): { challengeCode: string; earnedScore: number }[] {
  const results: { challengeCode: string; earnedScore: number }[] = [];

  for (const challenge of BUILT_IN_CHALLENGES) {
    const earnedScore = evaluateChallengeCompletion(deptId, challenge.code);
    if (earnedScore > 0) {
      results.push({ challengeCode: challenge.code, earnedScore });
    }
  }

  return results;
}

/**
 * 获取挑战的详细信息（用于API返回）
 */
export function getChallengeDetails(deptId: number, challengeCode: string) {
  const challenge = getChallengeDefinition(challengeCode);
  if (!challenge) return null;

  const record = getDeptChallengeRecord(deptId, challengeCode);
  const progress = evaluateChallengeProgress(deptId, challengeCode);
  const status = getChallengeStatus(deptId, challengeCode);

  return {
    ...challenge,
    status,
    progress: Math.min(progress, 100),
    record: record
      ? {
          startDate: record.startDate,
          endDate: record.endDate,
          earnedScore: record.earnedScore,
        }
      : null,
  };
}