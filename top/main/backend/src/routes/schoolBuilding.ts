import { Router, Request, Response } from 'express';
import { ApiResponse } from '../types/index.js';
import { prisma } from '../utils/prismaClient.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();

router.get(
  '/',
  asyncHandler(async (_req: Request, res: Response) => {
    const phases = await prisma.schoolBuilding.findMany({
      where: { is_featured: true },
      select: { id: true, title: true, description: true, phase: true, status: true, start_date: true, end_date: true, target_amount: true, raised_amount: true, currency: true, progress_percentage: true, image: true, completion_date: true, is_featured: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    });

    res.status(200).json({
      success: true,
      data: phases,
    } as ApiResponse);
  })
);

export { router as schoolBuildingRoutes };
