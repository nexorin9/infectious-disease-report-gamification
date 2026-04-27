/**
 * 成就系统类型定义
 */

export type AchievementStatus = 'locked' | 'unlocked';

export interface AchievementDefinition {
  code: string;
  name: string;
  description: string;
  rewardScore: number;
  condition: AchievementCondition;
  icon?: string;
}

export interface AchievementCondition {
  type:
    | 'first_report'
    | 'streak_days'
    | 'monthly_complete_rate'
    | 'self_correction'
    | 'consecutive_top3'
    | 'custom';
  params?: Record<string, unknown>;
}

export interface AchievementRecord {
  id: number;
  deptId: number;
  achievementCode: string;
  unlockedAt: string;
}

export interface AchievementProgress {
  achievementCode: string;
  status: AchievementStatus;
  progress: number; // 0-100
  earnedScore: number;
  unlockedAt?: string;
}

export interface Achievement {
  code: string;
  name: string;
  description: string;
  icon?: string;
  rewardScore: number;
  status: AchievementStatus;
  unlockedAt?: string;
}
