/**
 * 成就系统
 * 内置成就：初学者、及时雨、完美主义、火眼金睛、常胜将军
 */

import { getDb } from '../db/index.js';
import type {
  AchievementDefinition,
  AchievementStatus,
  AchievementRecord,
  AchievementProgress,
  Achievement,
} from '../types/achievement.js';

// 内置成就定义
export const BUILT_IN_ACHIEVEMENTS: AchievementDefinition[] = [
  {
    code: 'BEGINNER',
    name: '初学者',
    description: '首次上报传染病报告',
    rewardScore: 1,
    condition: {
      type: 'first_report',
    },
    icon: 'star',
  },
  {
    code: 'TIMELY_REPORTER',
    name: '及时雨',
    description: '连续7天零迟报',
    rewardScore: 10,
    condition: {
      type: 'streak_days',
      params: {
        streakDays: 7,
      },
    },
    icon: 'clock',
  },
  {
    code: 'PERFECTIONIST',
    name: '完美主义',
    description: '单月完整率100%',
    rewardScore: 20,
    condition: {
      type: 'monthly_complete_rate',
    },
    icon: 'check-circle',
  },
  {
    code: 'SELF_CORRECTOR',
    name: '火眼金睛',
    description: '发现并纠正自己的错误',
    rewardScore: 15,
    condition: {
      type: 'self_correction',
      params: {
        minCorrections: 1,
      },
    },
    icon: 'eye',
  },
  {
    code: 'CHAMPION',
    name: '常胜将军',
    description: '连续3个月排名前3',
    rewardScore: 50,
    condition: {
      type: 'consecutive_top3',
      params: {
        consecutiveMonths: 3,
        topN: 3,
      },
    },
    icon: 'trophy',
  },
];

/**
 * 获取所有成就定义
 */
export function getAllAchievementDefinitions(): AchievementDefinition[] {
  return [...BUILT_IN_ACHIEVEMENTS];
}

/**
 * 根据成就代码获取成就定义
 */
export function getAchievementDefinition(
  code: string
): AchievementDefinition | undefined {
  return BUILT_IN_ACHIEVEMENTS.find((a) => a.code === code);
}

/**
 * 检查成就是否已解锁
 */
export function isAchievementUnlocked(
  deptId: number,
  achievementCode: string
): boolean {
  const db = getDb();
  const achievement = getAchievementDefinition(achievementCode);
  if (!achievement) return false;

  const record = db
    .prepare(
      `SELECT da.unlocked_at FROM dept_achievements da
       JOIN achievement_definitions ad ON da.achievement_id = ad.id
       WHERE da.dept_id = ? AND ad.code = ?`
    )
    .get(deptId, achievementCode) as { unlocked_at: string } | undefined;

  return !!record;
}

/**
 * 获取科室的成就记录
 */
export function getDeptAchievementRecord(
  deptId: number,
  achievementCode: string
): AchievementRecord | undefined {
  const db = getDb();
  const record = db
    .prepare(
      `SELECT da.id, da.dept_id, ad.code as achievement_code, da.unlocked_at
       FROM dept_achievements da
       JOIN achievement_definitions ad ON da.achievement_id = ad.id
       WHERE da.dept_id = ? AND ad.code = ?`
    )
    .get(deptId, achievementCode) as
    | {
        id: number;
        dept_id: number;
        achievement_code: string;
        unlocked_at: string;
      }
    | undefined;

  if (!record) return undefined;

  return {
    id: record.id,
    deptId: record.dept_id,
    achievementCode: record.achievement_code,
    unlockedAt: record.unlocked_at,
  };
}

/**
 * 获取科室所有成就
 */
export function getDeptAchievements(deptId: number): Achievement[] {
  const achievements: Achievement[] = [];

  for (const def of BUILT_IN_ACHIEVEMENTS) {
    const record = getDeptAchievementRecord(deptId, def.code);
    achievements.push({
      code: def.code,
      name: def.name,
      description: def.description,
      icon: def.icon,
      rewardScore: def.rewardScore,
      status: record ? 'unlocked' : 'locked',
      unlockedAt: record?.unlockedAt,
    });
  }

  return achievements;
}

/**
 * 评估成就完成进度 (0-100)
 */
function evaluateAchievementProgress(
  deptId: number,
  achievement: AchievementDefinition
): number {
  switch (achievement.condition.type) {
    case 'first_report':
      return evaluateFirstReportProgress(deptId);
    case 'streak_days':
      return evaluateStreakNoLateProgress(deptId, achievement);
    case 'monthly_complete_rate':
      return evaluateMonthlyFullCompleteProgress(deptId);
    case 'self_correction':
      return evaluateSelfCorrectionProgress(deptId, achievement);
    case 'consecutive_top3':
      return evaluateTop3ConsecutiveMonthsProgress(deptId, achievement);
    default:
      return 0;
  }
}

/**
 * 评估首次上报成就进度
 */
function evaluateFirstReportProgress(deptId: number): number {
  const db = getDb();
  const result = db
    .prepare('SELECT COUNT(*) as count FROM reports WHERE dept_id = ?')
    .get(deptId) as { count: number };

  return result.count > 0 ? 100 : 0;
}

/**
 * 评估连续7天零迟报进度
 */
function evaluateStreakNoLateProgress(
  deptId: number,
  achievement: AchievementDefinition
): number {
  const db = getDb();
  const streakDays = (achievement.condition.params?.streakDays as number) ?? 7;

  // 查询最近报告，检查是否连续无迟报
  const result = db
    .prepare(
      `SELECT submit_date, is_late FROM reports
       WHERE dept_id = ?
       ORDER BY submit_date DESC
       LIMIT ?`
    )
    .all(deptId, streakDays) as { submit_date: string; is_late: number }[];

  if (result.length === 0) return 0;

  // 检查是否全部无迟报
  let streakCount = 0;
  for (const row of result) {
    if (row.is_late === 0) {
      streakCount++;
    } else {
      break;
    }
  }

  return Math.round((streakCount / streakDays) * 100);
}

/**
 * 评估单月完整率100%进度
 */
function evaluateMonthlyFullCompleteProgress(deptId: number): number {
  const db = getDb();
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthStartStr = monthStart.toISOString().split('T')[0];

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
 * 评估自我纠正成就进度
 */
function evaluateSelfCorrectionProgress(
  deptId: number,
  achievement: AchievementDefinition
): number {
  const db = getDb();
  const minCorrections =
    (achievement.condition.params?.minCorrections as number) ?? 1;

  const result = db
    .prepare(
      `SELECT SUM(corrected_times) as total_corrections
       FROM reports
       WHERE dept_id = ? AND corrected_times > 0`
    )
    .get(deptId) as { total_corrections: number | null };

  const totalCorrections = result.total_corrections ?? 0;

  if (totalCorrections >= minCorrections) return 100;
  return Math.round((totalCorrections / minCorrections) * 100);
}

/**
 * 评估连续3月排名前3成就进度
 */
function evaluateTop3ConsecutiveMonthsProgress(
  deptId: number,
  achievement: AchievementDefinition
): number {
  const db = getDb();
  const consecutiveMonths =
    (achievement.condition.params?.consecutiveMonths as number) ?? 3;
  const topN = (achievement.condition.params?.topN as number) ?? 3;

  // 获取最近3个月的排名情况
  const now = new Date();
  let monthsChecked = 0;
  let consecutiveCount = 0;

  for (let i = 0; i < consecutiveMonths; i++) {
    const targetDate = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const monthStart = targetDate.toISOString().split('T')[0];
    const nextMonth = new Date(targetDate.getFullYear(), targetDate.getMonth() + 1, 1);
    const monthEnd = nextMonth.toISOString().split('T')[0];

    // 查询该月科室排名
    const rankingResult = db
      .prepare(
        `SELECT dept_id, SUM(final_score) as total_score
         FROM reports
         WHERE dept_id = ? AND submit_date >= ? AND submit_date < ?
         GROUP BY dept_id`
      )
      .get(deptId, monthStart, monthEnd) as { dept_id: number; total_score: number } | undefined;

    if (!rankingResult) {
      break;
    }

    // 获取该月所有科室总分并排名
    const allDeptsRanking = db
      .prepare(
        `SELECT dept_id, SUM(final_score) as total_score
         FROM reports
         WHERE submit_date >= ? AND submit_date < ?
         GROUP BY dept_id
         ORDER BY total_score DESC`
      )
      .all(monthStart, monthEnd) as { dept_id: number; total_score: number }[];

    const rank =
      allDeptsRanking.findIndex((r) => r.dept_id === deptId) + 1;

    if (rank > 0 && rank <= topN) {
      consecutiveCount++;
    } else {
      break;
    }

    monthsChecked++;
  }

  if (monthsChecked === 0) return 0;
  return Math.round((consecutiveCount / consecutiveMonths) * 100);
}

/**
 * 解锁成就
 */
export function unlockAchievement(
  deptId: number,
  achievementCode: string
): boolean {
  const db = getDb();
  const achievement = getAchievementDefinition(achievementCode);
  if (!achievement) return false;

  // 检查是否已解锁
  if (isAchievementUnlocked(deptId, achievementCode)) return false;

  // 获取成就定义ID
  const defRecord = db
    .prepare('SELECT id FROM achievement_definitions WHERE code = ?')
    .get(achievementCode) as { id: number } | undefined;

  if (!defRecord) return false;

  const now = new Date().toISOString();

  try {
    db.prepare(
      `INSERT INTO dept_achievements (dept_id, achievement_id, unlocked_at)
       VALUES (?, ?, ?)`
    ).run(deptId, defRecord.id, now);
    return true;
  } catch {
    return false;
  }
}

/**
 * 检查并尝试解锁成就
 * @returns 解锁的成就列表
 */
export function checkAndUnlock(deptId: number): Achievement[] {
  const unlockedAchievements: Achievement[] = [];

  for (const achievement of BUILT_IN_ACHIEVEMENTS) {
    // 已经解锁的跳过
    if (isAchievementUnlocked(deptId, achievement.code)) continue;

    const progress = evaluateAchievementProgress(deptId, achievement);

    // 进度达到100%时解锁
    if (progress >= 100) {
      const success = unlockAchievement(deptId, achievement.code);
      if (success) {
        unlockedAchievements.push({
          code: achievement.code,
          name: achievement.name,
          description: achievement.description,
          icon: achievement.icon,
          rewardScore: achievement.rewardScore,
          status: 'unlocked',
          unlockedAt: new Date().toISOString(),
        });
      }
    }
  }

  return unlockedAchievements;
}

/**
 * 获取科室所有成就的进度
 */
export function getDeptAchievementProgress(
  deptId: number
): AchievementProgress[] {
  const progressList: AchievementProgress[] = [];

  for (const achievement of BUILT_IN_ACHIEVEMENTS) {
    const record = getDeptAchievementRecord(deptId, achievement.code);
    const progress = evaluateAchievementProgress(deptId, achievement);

    progressList.push({
      achievementCode: achievement.code,
      status: record ? 'unlocked' : 'locked',
      progress: Math.min(progress, 100),
      earnedScore: record ? achievement.rewardScore : 0,
      unlockedAt: record?.unlockedAt,
    });
  }

  return progressList;
}

/**
 * 评估科室所有成就（用于报告提交后调用）
 */
export function evaluateAllAchievements(
  deptId: number
): Achievement[] {
  return checkAndUnlock(deptId);
}

/**
 * 获取成就详细信息（用于API返回）
 */
export function getAchievementDetails(
  deptId: number,
  achievementCode: string
) {
  const achievement = getAchievementDefinition(achievementCode);
  if (!achievement) return null;

  const record = getDeptAchievementRecord(deptId, achievementCode);
  const progress = evaluateAchievementProgress(deptId, achievement);

  return {
    ...achievement,
    status: record ? 'unlocked' : 'locked',
    progress: Math.min(progress, 100),
    unlockedAt: record?.unlockedAt,
  };
}
