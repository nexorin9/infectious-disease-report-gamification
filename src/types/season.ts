/**
 * 赛季系统类型定义
 */

export interface Season {
  id: number;
  name: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
}

export interface DeptRanking {
  deptId: number;
  deptName: string;
  totalScore: number;
  rank: number;
  reportCount: number;
  avgScore: number;
  // 与上赛季对比
  lastRank?: number;
  rankChange?: number; // 正数=上升，负数=下降，0=不变
  scoreChange?: number; // 与上赛季分数差
}

export interface SeasonReport {
  seasonId: number;
  deptId: number;
  reports: SeasonReportItem[];
  summary: {
    totalReports: number;
    avgScore: number;
    timelyRate: number;
    completeRate: number;
    normRate: number;
  };
}

export interface SeasonReportItem {
  id: number;
  reportDate: string;
  reportType: string;
  finalScore: number;
  timelyScore: number;
  completeScore: number;
  normScore: number;
  correctedTimes: number;
}