import { Router, Request, Response } from 'express';
import { ApiResponse } from '../types/index.js';
import { prisma } from '../utils/prismaClient.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();

router.get(
  '/',
  asyncHandler(async (_req: Request, res: Response) => {
    try {
      const [teamMembers, timelineEvents] = await Promise.all([
        prisma.teamMember.findMany({
          where: { is_active: true },
          orderBy: [{ sort_order: 'asc' }, { createdAt: 'asc' }],
        }),
        prisma.timelineEvent.findMany({
          where: { is_active: true },
          orderBy: [{ sort_order: 'asc' }, { createdAt: 'asc' }],
        }),
      ]);

      res.status(200).json({
        success: true,
        data: {
          teamMembers,
          timelineEvents,
        },
      } as ApiResponse);
    } catch (error) {
      console.error('About content lookup failed:', error);
      throw error;
    }
  })
);

export { router as aboutRoutes };
