import { Router, Request, Response } from 'express';
import { body, validationResult } from '../middleware/validation.js';
import { ApiResponse } from '../types/index.js';
import { prisma } from '../utils/prismaClient.js';
import { Prisma } from '@prisma/client';

const router = Router();

function mapAvailability(value: string): 'WEEKDAYS' | 'WEEKENDS' | 'FLEXIBLE' {
  if (value === 'weekends') return 'WEEKENDS';
  if (value === 'flexible') return 'FLEXIBLE';
  return 'WEEKDAYS';
}

router.post(
  '/',
  [
    body('name').isString().trim().notEmpty().isLength({ max: 255 }).withMessage('Name is required and must be at most 255 characters'),
    body('email').isEmail().normalizeEmail().withMessage('Valid email is required'),
    body('phone').trim().notEmpty().withMessage('Phone is required'),
    body('skills').isArray({ min: 1, max: 50 }).withMessage('Select at least one skill'),
    body('skills.*').isString().trim().notEmpty().isLength({ max: 100 }),
    body('availability').isIn(['weekdays-morning', 'weekdays-afternoon', 'weekdays-evening', 'weekends', 'flexible']).withMessage('Select a valid availability'),
    body('motivation').trim().notEmpty().withMessage('Motivation is required'),
    body('occupation').optional().trim(),
    body('age').optional({ checkFalsy: true }).isInt({ min: 16, max: 100 }).withMessage('Age must be between 16 and 100').toInt(),
  ],
  async (req: Request, res: Response) => {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
      res.status(400).json({
        success: false,
        error: errors.array()[0]?.msg || 'Invalid volunteer payload',
      } as ApiResponse);
      return;
    }

    try {
      const {
        name,
        email,
        phone,
        age,
        occupation,
        skills,
        availability,
        motivation,
      } = req.body;

      const parsedAge =
        age !== undefined && age !== null && String(age).trim() !== ''
          ? Number(age)
          : null;

      const volunteer = await prisma.volunteer.create({
        data: {
          name: String(name).trim(), email, phone, skills,
          interests: [], availability: mapAvailability(availability),
          availability_details: availability, motivation,
          occupation: occupation || null,
          age: Number.isFinite(parsedAge) ? parsedAge : null,
        },
      });

      res.status(201).json({
        success: true,
        data: {
          id: volunteer.id,
          name: volunteer.name,
          email: volunteer.email,
          phone: volunteer.phone,
          skills: volunteer.skills,
          availability,
          status: 'pending',
          created_at: volunteer.createdAt,
        },
        message: 'Volunteer application submitted successfully',
      } as ApiResponse);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        res.status(409).json({ success: false, error: 'An application with that email already exists' } as ApiResponse);
        return;
      }
      console.error('Volunteer submission failed:', error);
      res.status(500).json({ success: false, error: 'Failed to submit volunteer application' } as ApiResponse);
    }
  }
);

export { router as volunteerRoutes };