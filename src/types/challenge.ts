/**
 * 挑战系统类型定义
 */

export type ChallengeStatus = 'locked' | 'in_progress' | 'completed';

export interface ChallengeDefinition {
  code: string;
  name: string;
  description: string;
  rewardScore: number;
  condition: ChallengeCondition;
  icon?: string;
}

export interface ChallengeCondition {
  type: 'weekly_zero_late' | 'monthly_full_complete' | 'streak_30' | 'custom';
  params?: Record<string, unknown>;
}

export interface ChallengeRecord {
  id: number;
  deptId: number;
  challengeCode: string;
  startDate: string;
  endDate?: string;
  status: ChallengeStatus;
  earnedScore: number;
}

export interface ChallengeProgress {
  challengeCode: string;
  status: ChallengeStatus;
  progress: number; // 0-100
  currentValue?: number;
  targetValue?: number;
  earnedScore: number;
  startDate?: string;
  endDate?: string;
}