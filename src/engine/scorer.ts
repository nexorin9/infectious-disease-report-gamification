/**
 * 传染病报告评分规则引擎
 * 评分维度：时效分、完整分、规范分、订正分
 */

export interface ReportData {
  submitDate: Date;
  diagnosisDate: Date;
  reportType: string;
  icdCode?: string;
  diagnosisName?: string;
  correctedTimes: number;
  [key: string]: unknown;
}

export interface ScoreWeights {
  timely: number;    // 0.4
  complete: number;   // 0.3
  norm: number;       // 0.2
  correction: number; // 0.1
}

export interface ScoreResult {
  timelyScore: number;
  completeScore: number;
  normScore: number;
  correctionScore: number;
  finalScore: number;
}

/**
 * 计算时效得分
 * 诊断到上报 <= 24h = 100分, 24-48h = 80分, 48-72h = 60分, > 72h = 0分
 */
export function calculateTimelyScore(submitDate: Date, diagnosisDate: Date): number {
  const diffHours = (submitDate.getTime() - diagnosisDate.getTime()) / (1000 * 60 * 60);

  if (diffHours <= 24) {
    return 100;
  } else if (diffHours < 48) {
    return 80;
  } else if (diffHours < 72) {
    return 60;
  } else {
    return 0;
  }
}

/**
 * 计算完整得分
 * 必填字段缺失数 / 总字段数 * 100
 */
export function calculateCompleteScore(reportData: ReportData, requiredFields: string[]): number {
  let missingCount = 0;

  for (const field of requiredFields) {
    const value = reportData[field];
    if (value === undefined || value === null || value === '') {
      missingCount++;
    }
  }

  const totalFields = requiredFields.length;
  return Math.round((1 - missingCount / totalFields) * 100);
}

/**
 * 计算规范得分
 * ICD编码与诊断名称匹配 = 100，不匹配 = 50
 * 如果没有提供ICD或诊断名，默认给满分
 */
export function calculateNormScore(diagnosisName?: string, icdCode?: string): number {
  if (!diagnosisName || !icdCode) {
    // 没有足够的校验信息，默认给满分
    return 100;
  }

  // 简单的ICD编码与诊断名匹配校验
  // 这里使用一个简单的规则：如果诊断名包含某个关键词且ICD以特定前缀开头，认为匹配
  const normalizedName = diagnosisName.toLowerCase().trim();
  const normalizedCode = icdCode.toLowerCase().trim();

  // 常见传染病ICD编码前缀映射
  const icdPrefixMap: Record<string, string[]> = {
    '霍乱': ['a00'],
    '痢疾': ['a03', 'a09'],
    '肝炎': ['b15', 'b16', 'b17', 'b18'],
    '肺结核': ['a15', 'a16', 'b20'],
    '麻疹': ['b05'],
    '疟疾': ['b50', 'b51', 'b52', 'b53', 'b54'],
    '流行性出血热': ['a98'],
    '狂犬病': ['a82'],
    '艾滋病': ['b20', 'b21', 'b22', 'b23', 'b24'],
    '淋病': ['a54', 'a55', 'a56'],
    '梅毒': ['a50', 'a51', 'a52', 'a53'],
    '新冠病毒': ['u07'],
    '禽流感': ['j09'],
    '流感': ['j09', 'j10', 'j11'],
  };

  for (const [disease, prefixes] of Object.entries(icdPrefixMap)) {
    if (normalizedName.includes(disease) || disease.includes(normalizedName)) {
      for (const prefix of prefixes) {
        if (normalizedCode.startsWith(prefix)) {
          return 100;
        }
      }
      // 诊断名匹配但ICD不匹配
      return 50;
    }
  }

  // 无法判断时给70分
  return 70;
}

/**
 * 计算订正得分
 * 无订正 = 100，每次订正扣20
 */
export function calculateCorrectionScore(correctedTimes: number): number {
  return Math.max(0, 100 - correctedTimes * 20);
}

/**
 * 计算最终得分（加权平均）
 * 时效分*0.4 + 完整分*0.3 + 规范分*0.2 + 订正分*0.1
 */
export function calculateFinalScore(scores: {
  timelyScore: number;
  completeScore: number;
  normScore: number;
  correctionScore: number;
}): number {
  const weights: ScoreWeights = {
    timely: 0.4,
    complete: 0.3,
    norm: 0.2,
    correction: 0.1,
  };

  const finalScore =
    scores.timelyScore * weights.timely +
    scores.completeScore * weights.complete +
    scores.normScore * weights.norm +
    scores.correctionScore * weights.correction;

  return Math.round(finalScore);
}

/**
 * 完整的评分计算
 */
export function calculateScore(
  reportData: ReportData,
  requiredFields: string[]
): ScoreResult {
  const timelyScore = calculateTimelyScore(reportData.submitDate, reportData.diagnosisDate);
  const completeScore = calculateCompleteScore(reportData, requiredFields);
  const normScore = calculateNormScore(reportData.diagnosisName, reportData.icdCode);
  const correctionScore = calculateCorrectionScore(reportData.correctedTimes);

  const finalScore = calculateFinalScore({
    timelyScore,
    completeScore,
    normScore,
    correctionScore,
  });

  return {
    timelyScore,
    completeScore,
    normScore,
    correctionScore,
    finalScore,
  };
}

// 必填字段列表（传染病报告卡常见必填字段）
export const REQUIRED_FIELDS = [
  'reportType',
  'diagnosisDate',
  'submitDate',
  'patientName',
  'patientId',
  'deptName',
];
