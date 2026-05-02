import { Router } from 'express';
import { getDb } from '../db/database';

const router = Router();

router.get('/', (req, res) => {
  const q = String(req.query.q ?? '').trim();
  if (q.length < 2) return res.json({ clients: [], cases: [] });

  const db = getDb();
  const like = `%${q}%`;

  const clients = db
    .prepare(
      `SELECT id, ico, name, address, vat_payer
       FROM clients
       WHERE name LIKE ? OR ico LIKE ?
       LIMIT 8`
    )
    .all(like, like);

  const cases = db
    .prepare(
      `SELECT ca.id, ca.tax_type, ca.period, ca.stage, ca.deadline,
              cl.name AS client_name, cl.ico
       FROM cases ca
       JOIN clients cl ON cl.id = ca.client_id
       WHERE cl.name LIKE ? OR cl.ico LIKE ? OR ca.period LIKE ? OR ca.tax_type LIKE ?
       ORDER BY ca.updated_at DESC
       LIMIT 10`
    )
    .all(like, like, like, like);

  res.json({ clients, cases });
});

export default router;
