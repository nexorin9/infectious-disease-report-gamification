/**
 * JSON 数据导入模块
 * JSON Schema: { dept_name, reports: [{ report_date, report_type, diagnosis_date, submit_date, icd_code, corrected, correction_count }] }
 */

import { readFileSync } from 'fs';
import { getDb } from '../db/index.js';
import { calculateScore, REQUIRED_FIELDS, ReportData } from '../engine/scorer.js';

export interface ReportRow {
  report_date: string;
  report_type: string;
  diagnosis_date: string;
  submit_date: string;
  icd_code?: string;
  corrected: number;
  correction_count: number;
}

export interface JSONImportData {
  dept_name: string;
  reports: ReportRow[];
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
 * 验证 JSON Schema
 */
export function validateJSONSchema(data: unknown): ValidationResult {
  const errors: string[] = [];

  if (!data || typeof data !== 'object') {
    errors.push('JSON根对象必须是对象');
    return { valid: false, errors };
  }

  const obj = data as Record<string, unknown>;

  if (typeof obj.dept_name !== 'string' || obj.dept_name.trim() === '') {
    errors.push('dept_name 字段缺失或为空');
  }

  if (!Array.isArray(obj.reports)) {
    errors.push('reports 字段必须是数组');
    return { valid: false, errors };
  }

  if (obj.reports.length === 0) {
    errors.push('reports 数组不能为空');
    return { valid: false, errors };
  }

  // 验证每条报告
  for (let i = 0; i < obj.reports.length; i++) {
    const report = obj.reports[i] as Record<string, unknown>;
    const rowErrors = validateReportItem(report, i);
    errors.push(...rowErrors);
  }

  return { valid: errors.length === 0, errors };
}

/**
 * 验证单条报告数据
 */
function validateReportItem(report: Record<string, unknown>, index: number): string[] {
  const errors: string[] = [];
  const prefix = `报告[${index}]`;

  if (typeof report.report_date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(report.report_date.trim())) {
    errors.push(`${prefix}: report_date 格式错误，应为 YYYY-MM-DD`);
  }

  if (typeof report.report_type !== 'string' || report.report_type.trim() === '') {
    errors.push(`${prefix}: report_type 不能为空`);
  }

  if (typeof report.diagnosis_date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(report.diagnosis_date.trim())) {
    errors.push(`${prefix}: diagnosis_date 格式错误，应为 YYYY-MM-DD`);
  }

  if (typeof report.submit_date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(report.submit_date.trim())) {
    errors.push(`${prefix}: submit_date 格式错误，应为 YYYY-MM-DD`);
  }

  // 可选字段检查
  if (report.icd_code !== undefined && typeof report.icd_code !== 'string') {
    errors.push(`${prefix}: icd_code 必须是字符串`);
  }

  const corrected = report.corrected;
  if (corrected !== undefined && (typeof corrected !== 'number' || (corrected !== 0 && corrected !== 1))) {
    errors.push(`${prefix}: corrected 必须为 0 或 1`);
  }

  const correctionCount = report.correction_count;
  if (correctionCount !== undefined && (typeof correctionCount !== 'number' || correctionCount < 0)) {
    errors.push(`${prefix}: correction_count 必须为非负数`);
  }

  // 检查日期逻辑
  if (typeof report.diagnosis_date === 'string' && typeof report.submit_date === 'string') {
    const diagDate = new Date(report.diagnosis_date);
    const subDate = new Date(report.submit_date);
    if (diagDate > subDate) {
      errors.push(`${prefix}: 诊断日期不能晚于上报日期`);
    }
  }

  return errors;
}

/**
 * 获取或创建科室ID
 */
function getOrCreateDept(deptName: string): number {
  const db = getDb();

  const existing = db.prepare('SELECT id FROM depts WHERE name = ?').get(deptName) as { id: number } | undefined;

  if (existing) {
    return existing.id;
  }

  const deptCode = 'DEPT_' + deptName.charCodeAt(0) + '_' + Date.now().toString(36);
  const result = db.prepare('INSERT INTO depts (name, dept_code) VALUES (?, ?)').run(deptName, deptCode);
  return result.lastInsertRowid as number;
}

/**
 * 批量导入报告数据
 */
function batchImport(deptId: number, reports: ReportRow[]): void {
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
      const diagnosisDateObj = new Date(report.diagnosis_date);
      const submitDateObj = new Date(report.submit_date);

      const reportData: ReportData = {
        submitDate: submitDateObj,
        diagnosisDate: diagnosisDateObj,
        reportType: report.report_type,
        icdCode: report.icd_code,
        diagnosisName: report.report_type,
        correctedTimes: report.correction_count,
      };

      const scores = calculateScore(reportData, REQUIRED_FIELDS);
      const isLate = submitDateObj.getTime() - diagnosisDateObj.getTime() > 24 * 60 * 60 * 1000 ? 1 : 0;

      insertReport.run(
        deptId,
        report.report_date,
        report.report_type,
        report.diagnosis_date,
        report.submit_date,
        scores.completeScore,
        scores.timelyScore,
        scores.normScore,
        report.correction_count,
        scores.finalScore,
        report.icd_code || null,
        report.report_type,
        isLate
      );
    }
  });

  insertMany(reports);
}

/**
 * 从 JSON 文件导入数据
 */
export function importFromJSON(jsonPath: string): ImportResult {
  const result: ImportResult = {
    successCount: 0,
    errorCount: 0,
    errors: [],
  };

  try {
    const content = readFileSync(jsonPath, 'utf-8');
    const data = JSON.parse(content);

    const validation = validateJSONSchema(data);
    if (!validation.valid) {
      result.errorCount = 1;
      result.errors.push({ row: 0, message: validation.errors.join('; ') });
      return result;
    }

    const importData = data as JSONImportData;
    const deptId = getOrCreateDept(importData.dept_name);

    batchImport(deptId, importData.reports);
    result.successCount = importData.reports.length;

  } catch (err) {
    const error = err as Error & { code?: string };
    if (error.code === 'ENOENT') {
      result.errorCount = 1;
      result.errors.push({ row: 0, message: `文件不存在：${jsonPath}` });
    } else if (error instanceof SyntaxError) {
      result.errorCount = 1;
      result.errors.push({ row: 0, message: `JSON 解析失败：${error.message}` });
    } else {
      result.errorCount = 1;
      result.errors.push({ row: 0, message: `导入失败：${error.message}` });
    }
  }

  return result;
}

/**
 * 解析 JSON 字符串内容（用于CLI或测试）
 */
export function parseJSONContent(content: string): JSONImportData | null {
  try {
    const data = JSON.parse(content);
    const validation = validateJSONSchema(data);
    if (!validation.valid) {
      return null;
    }
    return data as JSONImportData;
  } catch {
    return null;
  }
}