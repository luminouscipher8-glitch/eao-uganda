import { Router, Request, Response } from 'express';
import { prisma } from '../utils/prismaClient.js';
import { supabase } from '../lib/supabase.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';

const router = Router();

// Only real, explicitly published reports appear in the public API.
router.get('/', asyncHandler(async (_req: Request, res: Response) => {
  const reports = await prisma.financialReport.findMany({
    where: { is_published: true },
    orderBy: { createdAt: 'desc' },
    select: { id: true, title: true, period: true, summary: true, createdAt: true },
  });
  res.json({ success: true, data: reports.map(report => ({ ...report, downloadUrl: `/api/financial-reports/${encodeURIComponent(report.id)}/download` })) });
}));

router.get('/:id/download', asyncHandler(async (req: Request, res: Response) => {
  const id = req.params.id;
  if (!id) throw new AppError('Report ID is required', 400);
  const report = await prisma.financialReport.findFirst({ where: { id, is_published: true } });
  if (!report) throw new AppError('Report not found', 404);
  const { data, error } = await supabase.storage.from('eao-uploads').createSignedUrl(report.file_path, 60, { download: true });
  if (error || !data?.signedUrl) throw new AppError('Report download is unavailable', 503);
  res.redirect(302, data.signedUrl);
}));

export { router as financialReportsRoutes };
