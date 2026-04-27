import { describe, it, expect } from 'vitest';
import {
  calculateTimelyScore,
  calculateCompleteScore,
  calculateNormScore,
  calculateCorrectionScore,
  calculateFinalScore,
  calculateScore,
  ReportData,
  REQUIRED_FIELDS,
} from '../scorer.js';

describe('评分引擎测试', () => {
  describe('calculateTimelyScore - 时效分', () => {
    it('诊断到上报小于24小时，得100分', () => {
      const diagnosisDate = new Date('2024-01-01 10:00:00');
      const submitDate = new Date('2024-01-02 08:00:00'); // 约22小时后
      expect(calculateTimelyScore(submitDate, diagnosisDate)).toBe(100);
    });

    it('诊断到上报24-48小时之间，得80分', () => {
      const diagnosisDate = new Date('2024-01-01 10:00:00');
      const submitDate = new Date('2024-01-02 15:00:00'); // 约29小时后
      expect(calculateTimelyScore(submitDate, diagnosisDate)).toBe(80);
    });

    it('诊断到上报48-72小时之间，得60分', () => {
      const diagnosisDate = new Date('2024-01-01 10:00:00');
      const submitDate = new Date('2024-01-03 12:00:00'); // 约50小时后
      expect(calculateTimelyScore(submitDate, diagnosisDate)).toBe(60);
    });

    it('诊断到上报超过72小时，得0分', () => {
      const diagnosisDate = new Date('2024-01-01 10:00:00');
      const submitDate = new Date('2024-01-05 10:00:00'); // 4天后
      expect(calculateTimelyScore(submitDate, diagnosisDate)).toBe(0);
    });
  });

  describe('calculateCompleteScore - 完整分', () => {
    const requiredFields = ['patientName', 'patientId', 'diagnosisDate'];

    it('所有字段完整，得100分', () => {
      const reportData: ReportData = {
        submitDate: new Date(),
        diagnosisDate: new Date(),
        reportType: '流感',
        correctedTimes: 0,
        patientName: '张三',
        patientId: 'ID001',
      };
      expect(calculateCompleteScore(reportData, requiredFields)).toBe(100);
    });

    it('缺少一个字段，得约67分', () => {
      const reportData: ReportData = {
        submitDate: new Date(),
        diagnosisDate: new Date(),
        reportType: '流感',
        correctedTimes: 0,
        patientName: '张三',
        // 缺少 patientId (只有patientId缺失，diagnosisDate实际有值)
      };
      expect(calculateCompleteScore(reportData, requiredFields)).toBe(67);
    });
  });

  describe('calculateNormScore - 规范分', () => {
    it('ICD编码与诊断名称匹配，得100分', () => {
      expect(calculateNormScore('霍乱', 'A00.0')).toBe(100);
      expect(calculateNormScore('细菌性痢疾', 'A03.9')).toBe(100);
      expect(calculateNormScore('病毒性肝炎', 'B18.2')).toBe(100);
    });

    it('ICD编码与诊断名称不匹配，得50分', () => {
      expect(calculateNormScore('霍乱', 'A01.0')).toBe(50);
    });

    it('缺少任一信息，默认给100分', () => {
      expect(calculateNormScore(undefined, 'A00.0')).toBe(100);
      expect(calculateNormScore('霍乱', undefined)).toBe(100);
      expect(calculateNormScore(undefined, undefined)).toBe(100);
    });
  });

  describe('calculateCorrectionScore - 订正分', () => {
    it('无订正，得100分', () => {
      expect(calculateCorrectionScore(0)).toBe(100);
    });

    it('订正1次，得80分', () => {
      expect(calculateCorrectionScore(1)).toBe(80);
    });

    it('订正2次，得60分', () => {
      expect(calculateCorrectionScore(2)).toBe(60);
    });

    it('订正5次以上，得0分', () => {
      expect(calculateCorrectionScore(5)).toBe(0);
      expect(calculateCorrectionScore(10)).toBe(0);
    });
  });

  describe('calculateFinalScore - 最终分', () => {
    it('各项满分时，总分应为100', () => {
      const result = calculateFinalScore({
        timelyScore: 100,
        completeScore: 100,
        normScore: 100,
        correctionScore: 100,
      });
      expect(result).toBe(100);
    });

    it('各项中等分数时，按权重计算', () => {
      const result = calculateFinalScore({
        timelyScore: 80,
        completeScore: 60,
        normScore: 100,
        correctionScore: 80,
      });
      // 80*0.4 + 60*0.3 + 100*0.2 + 80*0.1 = 32 + 18 + 20 + 8 = 78
      expect(result).toBe(78);
    });

    it('各项最低分时，总分应为0', () => {
      const result = calculateFinalScore({
        timelyScore: 0,
        completeScore: 0,
        normScore: 0,
        correctionScore: 0,
      });
      expect(result).toBe(0);
    });
  });

  describe('calculateScore - 完整评分', () => {
    it('一份正常的报告应能正确计算各项得分', () => {
      const reportData: ReportData = {
        submitDate: new Date('2024-01-02 10:00:00'),
        diagnosisDate: new Date('2024-01-01 10:00:00'),
        reportType: '流感',
        correctedTimes: 0,
        patientName: '张三',
        patientId: 'ID001',
        deptName: '感染科',
      };

      const result = calculateScore(reportData, REQUIRED_FIELDS);

      // 24小时内上报 -> 100
      expect(result.timelyScore).toBe(100);
      // 所有字段完整(含deptName) -> 100
      expect(result.completeScore).toBe(100);
      // 无诊断名和ICD -> 100
      expect(result.normScore).toBe(100);
      // 无订正 -> 100
      expect(result.correctionScore).toBe(100);
      // 最终分 100
      expect(result.finalScore).toBe(100);
    });

    it('迟报且有订正的报告', () => {
      const reportData: ReportData = {
        submitDate: new Date('2024-01-05 10:00:00'),
        diagnosisDate: new Date('2024-01-01 10:00:00'),
        reportType: '流感',
        icdCode: 'J09',
        diagnosisName: '禽流感',
        correctedTimes: 2,
        patientName: '张三',
        patientId: 'ID001',
        deptName: '感染科',
      };

      const result = calculateScore(reportData, REQUIRED_FIELDS);

      // 4天迟报 -> 0
      expect(result.timelyScore).toBe(0);
      // 所有字段完整 -> 100
      expect(result.completeScore).toBe(100);
      // 有诊断名和ICD，已匹配 -> 100
      expect(result.normScore).toBe(100);
      // 订正2次 -> 60
      expect(result.correctionScore).toBe(60);
      // 最终分 0*0.4 + 100*0.3 + 100*0.2 + 60*0.1 = 56
      expect(result.finalScore).toBe(56);
    });
  });
});
