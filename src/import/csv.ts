/**
 * CSV 数据导入模块
 * CSV格式：科室名称,报告日期,传染病类型,诊断日期,上报日期,ICD编码,是否被订正（0/1）,订正次数
 */

import { readFileSync } from 'fs';
import { getDb } from '../db/index.js';
import { calculateScore, REQUIRED_FIELDS, ReportData } from '../engine/scorer.js';

export interface ReportRow {
  deptName: string;
  reportDate: string;
  reportType: string;
  diagnosisDate: string;
  submitDate: string;
  icdCode?: string;
  corrected: number; // 0 或 1
  correctionCount: number;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export interface ImportResult {
  successCount: number;
  errorCount: number;
  errors: Array<{ row: number; message: string }>;
}

/**
 * 解析 CSV 行，处理带引号的字段
 */
export function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    const nextChar = line[i + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        // 转义的引号
        current += '"';
        i++;
      } else {
        // 开始或结束引号区域
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }

  // 最后一个字段
  result.push(current.trim());

  return result;
}

/**
 * 验证单行数据
 */
export function validateRow(row: string[], rowIndex: number): ValidationResult {
  const errors: string[] = [];

  if (row.length < 8) {
    errors.push(`字段数量不足，期望8个字段，实际${row.length}个`);
    return { valid: false, errors };
  }

  const [deptName, reportDate, reportType, diagnosisDate, submitDate, icdCode, corrected, correctionCount] = row;

  if (!deptName || deptName.trim() === '') {
    errors.push('科室名称不能为空');
  }

  if (!reportDate || !/^\d{4}-\d{2}-\d{2}$/.test(reportDate.trim())) {
    errors.push(`报告日期格式错误，应为 YYYY-MM-DD，实际：${reportDate}`);
  }

  if (!reportType || reportType.trim() === '') {
    errors.push('传染病类型不能为空');
  }

  if (!diagnosisDate || !/^\d{4}-\d{2}-\d{2}$/.test(diagnosisDate.trim())) {
    errors.push(`诊断日期格式错误，应为 YYYY-MM-DD，实际：${diagnosisDate}`);
  }

  if (!submitDate || !/^\d{4}-\d{2}-\d{2}$/.test(submitDate.trim())) {
    errors.push(`上报日期格式错误，应为 YYYY-MM-DD，实际：${submitDate}`);
  }

  const diagDate = new Date(diagnosisDate);
  const subDate = new Date(submitDate);
  if (diagDate > subDate) {
    errors.push(`诊断日期(${diagnosisDate})不能晚于上报日期(${submitDate})`);
  }

  const correctedNum = parseInt(corrected, 10);
  if (isNaN(correctedNum) || (correctedNum !== 0 && correctedNum !== 1)) {
    errors.push(`是否被订正应为0或1，实际：${corrected}`);
  }

  const correctionCountNum = parseInt(correctionCount, 10);
  if (isNaN(correctionCountNum) || correctionCountNum < 0) {
    errors.push(`订正次数应为非负整数，实际：${correctionCount}`);
  }

  return { valid: errors.length === 0, errors };
}

/**
 * 将CSV行转换为ReportRow对象
 */
export function parseRowToReport(row: string[]): ReportRow {
  const [deptName, reportDate, reportType, diagnosisDate, submitDate, icdCode, corrected, correctionCount] = row;

  return {
    deptName: deptName.trim(),
    reportDate: reportDate.trim(),
    reportType: reportType.trim(),
    diagnosisDate: diagnosisDate.trim(),
    submitDate: submitDate.trim(),
    icdCode: icdCode?.trim() || undefined,
    corrected: parseInt(corrected, 10) || 0,
    correctionCount: parseInt(correctionCount, 10) || 0,
  };
}

/**
 * 获取或创建科室ID
 */
function getOrCreateDept(deptName: string): number {
  const db = getDb();

  // 尝试查找科室
  const existing = db.prepare('SELECT id FROM depts WHERE name = ?').get(deptName) as { id: number } | undefined;

  if (existing) {
    return existing.id;
  }

  // 生成科室代码（取科室名拼音首字母或随机）
  const deptCode = 'DEPT_' + deptName.charCodeAt(0) + '_' + Date.now().toString(36);

  // 创建新科室
  const result = db.prepare('INSERT INTO depts (name, dept_code) VALUES (?, ?)').run(deptName, deptCode);
  return result.lastInsertRowid as number;
}

/**
 * 批量导入报告数据
 */
export function batchImport(deptId: number, reports: ReportRow[]): void {
  const db = getDb();

  const insertReport = db.prepare(`
    INSERT INTO reports (
      dept_id, report_date, report_type, diagnosis_date, submit_date,
      complete_score, timely_score, norm_score, corrected_times, final_score,
      icd_code, diagnosis_name, is_late
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertMany = db.transaction((rows: ReportRow[]) => {
    for (const report of rows) {
      const diagnosisDateObj = new Date(report.diagnosisDate);
      const submitDateObj = new Date(report.submitDate);

      // 计算得分
      const reportData: ReportData = {
        submitDate: submitDateObj,
        diagnosisDate: diagnosisDateObj,
        reportType: report.reportType,
        icdCode: report.icdCode,
        diagnosisName: report.reportType, // 使用报告类型作为诊断名
        correctedTimes: report.correctionCount,
      };

      const scores = calculateScore(reportData, REQUIRED_FIELDS);
      const isLate = submitDateObj.getTime() - diagnosisDateObj.getTime() > 24 * 60 * 60 * 1000 ? 1 : 0;

      insertReport.run(
        deptId,
        report.reportDate,
        report.reportType,
        report.diagnosisDate,
        report.submitDate,
        scores.completeScore,
        scores.timelyScore,
        scores.normScore,
        report.correctionCount,
        scores.finalScore,
        report.icdCode || null,
        report.reportType,
        isLate
      );
    }
  });

  insertMany(reports);
}

/**
 * 从CSV文件导入数据
 */
export function importFromCSV(filePath: string): ImportResult {
  const result: ImportResult = {
    successCount: 0,
    errorCount: 0,
    errors: [],
  };

  try {
    const content = readFileSync(filePath, 'utf-8');
    const lines = content.split('\n').filter(line => line.trim() !== '');

    if (lines.length < 2) {
      result.errorCount = 1;
      result.errors.push({ row: 0, message: 'CSV文件内容不足（需要表头+至少一行数据）' });
      return result;
    }

    // 跳过表头，从第2行开始
    const dataLines = lines.slice(1);

    // 按科室分组
    const deptReports = new Map<string, ReportRow[]>();

    for (let i = 0; i < dataLines.length; i++) {
      const row = parseCSVLine(dataLines[i]);
      const validation = validateRow(row, i + 2); // 行号从2开始（表头为1）

      if (!validation.valid) {
        result.errorCount++;
        result.errors.push({
          row: i + 2,
          message: validation.errors.join('; ')
        });
        continue;
      }

      const report = parseRowToReport(row);
      const deptName = report.deptName;

      if (!deptReports.has(deptName)) {
        deptReports.set(deptName, []);
      }
      deptReports.get(deptName)!.push(report);
    }

    // 批量导入每个科室的数据
    for (const [deptName, reports] of deptReports) {
      try {
        const deptId = getOrCreateDept(deptName);
        batchImport(deptId, reports);
        result.successCount += reports.length;
      } catch (err) {
        const error = err as Error;
        result.errorCount += reports.length;
        result.errors.push({
          row: -1,
          message: `科室${deptName}导入失败：${error.message}`
        });
      }
    }

  } catch (err) {
    const error = err as Error;
    result.errorCount = 1;
    result.errors.push({ row: 0, message: `读取文件失败：${error.message}` });
  }

  return result;
}

/**
 * 解析CSV字符串内容（用于CLI或测试）
 */
export function parseCSVContent(content: string): { headers: string[]; rows: string[][] } {
  const lines = content.split('\n').filter(line => line.trim() !== '');

  if (lines.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = parseCSVLine(lines[0]);
  const rows = lines.slice(1).map(line => parseCSVLine(line));

  return { headers, rows };
}
