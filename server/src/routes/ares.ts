import { Router } from 'express';
import { lookupIco } from '../services/ares';

const router = Router();

router.get('/:ico', async (req, res) => {
  try {
    const subject = await lookupIco(req.params.ico);
    res.json(subject);
  } catch (err: any) {
    const status = err.message.includes('nenalezeno') ? 404 : 502;
    res.status(status).json({ error: err.message });
  }
});

export default router;
