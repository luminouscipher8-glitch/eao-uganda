import { Router, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../utils/prismaClient.js';
import { uploadService } from '../services/uploadService.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { body, param, rejectInvalidRequest } from '../middleware/validation.js';

const router = Router();
const fields = [
  body('title').isString().trim().notEmpty().isLength({ max: 200 }),
  body('period').isString().trim().notEmpty().isLength({ max: 100 }),
  body('summary').optional({ nullable: true }).isString().trim().isLength({ max: 2000 }),
  body('file_path').isString().trim().notEmpty().isLength({ max: 1000 }),
  body('is_published').optional().isBoolean().toBoolean(),
];

async function requirePdf(path: string) {
  if (!path.startsWith('reports/') || path.includes('..')) throw new AppError('Upload the PDF to the reports folder first', 400);
  const info = await uploadService.getFileInfo(path);
  if (!info) throw new AppError('Report file not found', 400);
  if (info.contentType !== 'application/pdf') throw new AppError('Report file must be a PDF', 400);
}

router.get('/', asyncHandler(async (_req: Request, res: Response) => {
  const reports = await prisma.financialReport.findMany({ orderBy: { createdAt: 'desc' } });
  res.json({ success: true, data: reports });
}));

router.post('/', fields, rejectInvalidRequest, asyncHandler(async (req: Request, res: Response) => {
  const { title, period, summary, file_path, is_published } = req.body;
  await requirePdf(file_path);
  const report = await prisma.financialReport.create({ data: { title, period, summary: summary ?? null, file_path, is_published: is_published ?? false } });
  res.status(201).json({ success: true, data: report });
}));

router.put('/:id', [param('id').notEmpty(), ...fields], rejectInvalidRequest, asyncHandler(async (req: Request, res: Response) => {
  const id = req.params.id!;
  const { title, period, summary, file_path, is_published } = req.body;
  if (!await prisma.financialReport.findUnique({ where: { id } })) throw new AppError('Report not found', 404);
  await requirePdf(file_path);
  const data: Prisma.FinancialReportUpdateInput = { title, period, summary: summary ?? null, file_path, ...(is_published !== undefined && { is_published }) };
  const report = await prisma.financialReport.update({ where: { id }, data });
  res.json({ success: true, data: report });
}));

// Deleting a catalog entry does not delete the underlying storage object.
router.delete('/:id', [param('id').notEmpty()], rejectInvalidRequest, asyncHandler(async (req: Request, res: Response) => {
  const result = await prisma.financialReport.deleteMany({ where: { id: req.params.id! } });
  if (!result.count) throw new AppError('Report not found', 404);
  res.json({ success: true, message: 'Report removed from the catalog' });
}));

export { router as adminFinancialReportRoutes };
