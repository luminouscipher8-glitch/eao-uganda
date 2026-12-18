import { Router, Request, Response } from 'express';
import { BeneficiaryStatus, DonationStatus } from '@prisma/client';
import { ApiResponse } from '../types/index.js';
import { prisma } from '../utils/prismaClient.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();
const FOUNDED_YEAR = 2016;

router.get(
  '/',
  asyncHandler(async (_req: Request, res: Response) => {
    const [childrenEducated, districts, completedDonations, reconciledDonations] =
      await Promise.all([
      prisma.beneficiary.count({
        where: {
          status: {
            in: [BeneficiaryStatus.ACTIVE, BeneficiaryStatus.GRADUATED],
          },
        },
      }),
      prisma.program.groupBy({
        by: ['location'],
        where: {
          is_active: true,
          location: { not: null },
        },
        _count: { _all: true },
      }),
      prisma.donation.count({
        where: { status: DonationStatus.COMPLETED },
      }),
      prisma.donation.count({
        where: {
          status: DonationStatus.COMPLETED,
          payment_id: { not: null },
        },
      }),
    ]);

    const transparencyScore =
      completedDonations === 0
        ? 0
        : Math.round((reconciledDonations / completedDonations) * 100);
    const childrenCount = childrenEducated;
    const districtCount = districts.length;

    const response: ApiResponse = {
      success: true,
      data: {
        childrenEducated: childrenCount,
        districts: districtCount,
        yearsOfService: Math.max(
          1,
          new Date().getUTCFullYear() - FOUNDED_YEAR
        ),
        transparencyScore,
        hasImpactData:
          childrenCount > 0 || districtCount > 0 || completedDonations > 0,
      },
    };

    res.status(200).json(response);
  })
);

export { router as impactRoutes };
