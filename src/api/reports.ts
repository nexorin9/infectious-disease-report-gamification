/**
 * 报告记录 CRUD REST API
 */

import { Router, Request, Response } from 'express';
import { getDb } from '../db/index.js';
import { calculateScore, REQUIRED_FIELDS, ReportData } from '../engine/scorer.js';

const router = Router();

interface ReportRow {
  id?: number;
  dept_id: number;
  report_date: string;
  report_type: string;
  diagnosis_date: string;
  submit_date: string;
  complete_score?: number;
  timely_score?: number;
  norm_score?: number;
  corrected_times?: number;
  final_score?: number;
  icd_code?: string;
  diagnosis_name?: string;
  is_late?: number;
}

// GET /api/reports - 列表查询，支持分页
router.get('/', (req: Request, res: Response) => {
  try {
    const db = getDb();
    const page = parseInt(req.query.page as string) || 1;
    const pageSize = parseInt(req.query.pageSize as string) || 20;
    const offset = (page - 1) * pageSize;

    const deptId = req.query.dept_id ? parseInt(req.query.dept_id as string) : null;
    const from = req.query.from as string;
    const to = req.query.to as string;

    let whereClause = '';
    const params: (string | number)[] = [];

    if (deptId) {
      whereClause += ' WHERE r.dept_id = ?';
      params.push(deptId);
    }

    if (from) {
      whereClause += whereClause ? ' AND r.submit_date >= ?' : ' WHERE r.submit_date >= ?';
      params.push(from);
    }

    if (to) {
      whereClause += whereClause ? ' AND r.submit_date <= ?' : ' WHERE r.submit_date <= ?';
      params.push(to);
    }

    // 获取总数
    const countStmt = db.prepare(`
      SELECT COUNT(*) as total FROM reports r ${whereClause}
    `);
    const countResult = countStmt.get(...params) as { total: number };
    const total = countResult.total;

    // 获取数据
    const dataStmt = db.prepare(`
      SELECT r.*, d.name as dept_name
      FROM reports r
      LEFT JOIN depts d ON r.dept_id = d.id
      ${whereClause}
      ORDER BY r.submit_date DESC, r.id DESC
      LIMIT ? OFFSET ?
    `);
    const rows = dataStmt.all(...params, pageSize, offset);

    res.json({
      data: rows,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize)
      }
    });
  } catch (error) {
    console.error('获取报告列表失败:', error);
    res.status(500).json({ error: '获取报告列表失败' });
  }
});

// GET /api/reports/:id - 单条详情
router.get('/:id', (req: Request, res: Response) => {
  try {
    const db = getDb();
    const id = parseInt(req.params.id);

    const stmt = db.prepare(`
      SELECT r.*, d.name as dept_name
      FROM reports r
      LEFT JOIN depts d ON r.dept_id = d.id
      WHERE r.id = ?
    `);
    const row = stmt.get(id);

    if (!row) {
      res.status(404).json({ error: '报告不存在' });
      return;
    }

    res.json(row);
  } catch (error) {
    console.error('获取报告详情失败:', error);
    res.status(500).json({ error: '获取报告详情失败' });
  }
});

// POST /api/reports - 新增单条报告（创建时自动调用评分引擎）
router.post('/', async (req: Request, res: Response) => {
  try {
    const db = getDb();
    const {
      dept_id,
      report_date,
      report_type,
      diagnosis_date,
      submit_date,
      icd_code,
      diagnosis_name,
      corrected_times = 0
    } = req.body;

    // 参数校验
    if (!dept_id || !report_date || !report_type || !diagnosis_date || !submit_date) {
      res.status(400).json({ error: '缺少必填字段' });
      return;
    }

    // 验证科室存在
    const deptStmt = db.prepare('SELECT id FROM depts WHERE id = ?');
    const dept = deptStmt.get(dept_id);
    if (!dept) {
      res.status(400).json({ error: '科室不存在' });
      return;
    }

    // 准备报告数据用于评分
    const reportData: ReportData = {
      submitDate: new Date(submit_date),
      diagnosisDate: new Date(diagnosis_date),
      reportType: report_type,
      icdCode: icd_code,
      diagnosisName: diagnosis_name,
      correctedTimes: corrected_times,
    };

    // 调用评分引擎计算分数
    const scoreResult = calculateScore(reportData, REQUIRED_FIELDS);

    // 判断是否迟报
    const diffHours = (new Date(submit_date).getTime() - new Date(diagnosis_date).getTime()) / (1000 * 60 * 60);
    const isLate = diffHours > 24 ? 1 : 0;

    // 插入数据库
    const insertStmt = db.prepare(`
      INSERT INTO reports (
        dept_id, report_date, report_type, diagnosis_date, submit_date,
        complete_score, timely_score, norm_score, corrected_times, final_score,
        icd_code, diagnosis_name, is_late
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const result = insertStmt.run(
      dept_id,
      report_date,
      report_type,
      diagnosis_date,
      submit_date,
      scoreResult.completeScore,
      scoreResult.timelyScore,
      scoreResult.normScore,
      corrected_times,
      scoreResult.finalScore,
      icd_code || null,
      diagnosis_name || null,
      isLate
    );

    // 获取刚插入的数据
    const newReport = db.prepare('SELECT * FROM reports WHERE id = ?').get(result.lastInsertRowid);

    res.status(201).json(newReport);
  } catch (error) {
    console.error('创建报告失败:', error);
    res.status(500).json({ error: '创建报告失败' });
  }
});

// PUT /api/reports/:id - 更新报告
router.put('/:id', async (req: Request, res: Response) => {
  try {
    const db = getDb();
    const id = parseInt(req.params.id);
    const {
      report_date,
      report_type,
      diagnosis_date,
      submit_date,
      icd_code,
      diagnosis_name,
      corrected_times
    } = req.body;

    // 检查报告是否存在
    const existingStmt = db.prepare('SELECT * FROM reports WHERE id = ?');
    const existing = existingStmt.get(id);
    if (!existing) {
      res.status(404).json({ error: '报告不存在' });
      return;
    }

    // 使用新数据或现有数据计算分数
    const reportData: ReportData = {
      submitDate: new Date(submit_date || (existing as ReportRow).submit_date),
      diagnosisDate: new Date(diagnosis_date || (existing as ReportRow).diagnosis_date),
      reportType: report_type || (existing as ReportRow).report_type,
      icdCode: icd_code !== undefined ? icd_code : (existing as ReportRow).icd_code,
      diagnosisName: diagnosis_name !== undefined ? diagnosis_name : (existing as ReportRow).diagnosis_name,
      correctedTimes: corrected_times !== undefined ? corrected_times : (existing as ReportRow).corrected_times || 0,
    };

    const scoreResult = calculateScore(reportData, REQUIRED_FIELDS);

    // 判断是否迟报
    const diffHours = (reportData.submitDate.getTime() - reportData.diagnosisDate.getTime()) / (1000 * 60 * 60);
    const isLate = diffHours > 24 ? 1 : 0;

    // 更新数据
    const updateStmt = db.prepare(`
      UPDATE reports SET
        report_date = COALESCE(?, report_date),
        report_type = COALESCE(?, report_type),
        diagnosis_date = COALESCE(?, diagnosis_date),
        submit_date = COALESCE(?, submit_date),
        icd_code = ?,
        diagnosis_name = ?,
        corrected_times = COALESCE(?, corrected_times),
        complete_score = ?,
        timely_score = ?,
        norm_score = ?,
        final_score = ?,
        is_late = ?,
        updated_at = datetime('now')
      WHERE id = ?
    `);

    updateStmt.run(
      report_date || null,
      report_type || null,
      diagnosis_date || null,
      submit_date || null,
      icd_code || null,
      diagnosis_name || null,
      corrected_times,
      scoreResult.completeScore,
      scoreResult.timelyScore,
      scoreResult.normScore,
      scoreResult.finalScore,
      isLate,
      id
    );

    // 获取更新后的数据
    const updatedReport = db.prepare(`
      SELECT r.*, d.name as dept_name
      FROM reports r
      LEFT JOIN depts d ON r.dept_id = d.id
      WHERE r.id = ?
    `).get(id);

    res.json(updatedReport);
  } catch (error) {
    console.error('更新报告失败:', error);
    res.status(500).json({ error: '更新报告失败' });
  }
});

// DELETE /api/reports/:id - 删除报告
router.delete('/:id', (req: Request, res: Response) => {
  try {
    const db = getDb();
    const id = parseInt(req.params.id);

    // 检查报告是否存在
    const existingStmt = db.prepare('SELECT id FROM reports WHERE id = ?');
    const existing = existingStmt.get(id);
    if (!existing) {
      res.status(404).json({ error: '报告不存在' });
      return;
    }

    // 删除报告
    const deleteStmt = db.prepare('DELETE FROM reports WHERE id = ?');
    deleteStmt.run(id);

    res.json({ message: '报告已删除', id });
  } catch (error) {
    console.error('删除报告失败:', error);
    res.status(500).json({ error: '删除报告失败' });
  }
});

export default router;