import { Router } from 'express';
import { getDb } from '../db/database';

const router = Router();

router.get('/', (_req, res) => {
  const db = getDb();

  const casesByMonth = db.prepare(`
    SELECT strftime('%Y-%m', created_at) AS month, COUNT(*) AS count
    FROM cases GROUP BY month ORDER BY month DESC LIMIT 12
  `).all() as { month: string; count: number }[];

  const archivedByMonth = db.prepare(`
    SELECT strftime('%Y-%m', sl.created_at) AS month, COUNT(*) AS count
    FROM stage_log sl
    WHERE sl.to_stage = (SELECT code FROM stages WHERE role = 'archived' LIMIT 1)
    GROUP BY month ORDER BY month DESC LIMIT 12
  `).all() as { month: string; count: number }[];

  // Average days spent in each stage (time between entering and leaving)
  const avgDaysPerStage = db.prepare(`
    SELECT to_stage AS stage,
           ROUND(AVG(julianday(next_at) - julianday(created_at)), 1) AS avg_days
    FROM (
      SELECT to_stage, created_at,
        LEAD(created_at) OVER (PARTITION BY case_id ORDER BY created_at) AS next_at
      FROM stage_log
    )
    WHERE next_at IS NOT NULL
    GROUP BY to_stage
    ORDER BY avg_days DESC
  `).all() as { stage: string; avg_days: number }[];

  // Average total days from creation to archive
  const avgTotalRow = db.prepare(`
    SELECT ROUND(AVG(julianday(a.created_at) - julianday(f.created_at)), 1) AS avg_days
    FROM (
      SELECT case_id, MIN(created_at) AS created_at FROM stage_log GROUP BY case_id
    ) f
    JOIN (
      SELECT case_id, created_at FROM stage_log
      WHERE to_stage = (SELECT code FROM stages WHERE role = 'archived' LIMIT 1)
    ) a ON a.case_id = f.case_id
  `).get() as { avg_days: number | null };

  const byTaxType = db.prepare(`
    SELECT tax_type, COUNT(*) AS count FROM cases GROUP BY tax_type ORDER BY count DESC
  `).all() as { tax_type: string; count: number }[];

  const topClients = db.prepare(`
    SELECT cl.name, cl.ico, COUNT(ca.id) AS case_count
    FROM clients cl JOIN cases ca ON ca.client_id = cl.id
    GROUP BY cl.id ORDER BY case_count DESC LIMIT 10
  `).all() as { name: string; ico: string; case_count: number }[];

  // Stage labels from DB
  const stageRows = db.prepare('SELECT code, label FROM stages ORDER BY position').all() as { code: string; label: string }[];
  const stageLabels: Record<string, string> = {};
  for (const s of stageRows) stageLabels[s.code] = s.label;

  res.json({
    casesByMonth: [...casesByMonth].reverse(),
    archivedByMonth: [...archivedByMonth].reverse(),
    avgDaysPerStage,
    avgTotalDays: avgTotalRow?.avg_days ?? null,
    byTaxType,
    topClients,
    stageLabels,
  });
});

export default router;
