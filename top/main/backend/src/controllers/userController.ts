import { Request, Response } from 'express';
import { db } from '../utils/database.js';
import { SupabaseAuth } from '../middleware/supabaseAuth.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { AuthenticatedRequest, ApiResponse } from '../types/index.js';
import { supabase } from '../lib/supabase.js';

async function ensureProfile(userId: string, email: string) {
  return db.prisma.$transaction(async (tx) => {
    await tx.auth_users.upsert({ where: { id: userId }, create: { id: userId, email }, update: email ? { email } : {} });
    return tx.userProfile.upsert({ where: { userId }, create: { userId }, update: {} });
  });
}

export class UserController {
  /**
   * Get current user profile
   */
  getProfile = asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const userId = SupabaseAuth.extractUserId(req);
    
    if (!userId) {
      throw new AppError('User not authenticated', 401);
    }

    const userProfile = await ensureProfile(userId, req.user?.email || '');

    const response: ApiResponse = {
      success: true,
      data: { user: userProfile },
    };

    res.status(200).json(response);
  });

  /**
   * Update user profile
   */
  updateProfile = asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const userId = SupabaseAuth.extractUserId(req);
    
    if (!userId) {
      throw new AppError('User not authenticated', 401);
    }

    const { username, firstName, lastName, bio, avatar } = req.body;
    await ensureProfile(userId, req.user?.email || '');

    // Check if username is taken (if being updated)
    if (username) {
      const existingProfile = await (db.prisma as any).userProfile.findFirst({
        where: {
          username,
          userId: { not: userId },
        },
      });

      if (existingProfile) {
        throw new AppError('Username is already taken', 409);
      }
    }

    const updatedProfile = await db.updateUserProfile(userId, {
      username,
      firstName,
      lastName,
      bio,
      avatar,
    });

    const response: ApiResponse = {
      success: true,
      data: { user: updatedProfile },
      message: 'Profile updated successfully',
    };

    res.status(200).json(response);
  });

  /**
   * Get all users (admin only)
   */
  getAllUsers = asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const page = Math.max(1, parseInt(req.query.page as string, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string, 10) || 10));

    const [users, total] = await Promise.all([
      (db.prisma as any).userProfile.findMany({
        skip: (page - 1) * limit,
        take: limit,
        include: {
          authUser: {
            select: {
              id: true,
              email: true,
              created_at: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      (db.prisma as any).userProfile.count(),
    ]);

    const response: ApiResponse = {
      success: true,
      data: {
        users,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit),
          hasNext: page * limit < total,
          hasPrev: page > 1,
        },
      },
    };

    res.status(200).json(response);
  });

  /**
   * Delete user account (admin or self)
   */
  deleteAccount = asyncHandler(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const targetUserId = req.params.id;
    const currentUserId = SupabaseAuth.extractUserId(req);

    if (!currentUserId) {
      throw new AppError('User not authenticated', 401);
    }

    // Users can only delete their own account unless they're admin
    const isAdmin = req.user?.role === 'admin';

if (currentUserId !== targetUserId && !isAdmin) {
  throw new AppError('Insufficient permissions', 403);
}

    if (!targetUserId) throw new AppError('User ID is required', 400);
    const { error } = await supabase.auth.admin.deleteUser(targetUserId);
    if (error) {
      console.error('Auth account deletion failed:', error.message);
      throw new AppError('Could not delete the sign-in account', 502);
    }
    // Keep financial/contact records while removing the public profile and account identifiers.
    await db.prisma.$transaction(async (tx) => {
      await tx.userProfile.deleteMany({ where: { userId: targetUserId } });
      await tx.auth_users.updateMany({ where: { id: targetUserId }, data: { email: '', phone: null } });
    });

    const response: ApiResponse = {
      success: true,
      message: 'Sign-in account deleted. Financial and contact records are retained.',
    };

    res.status(200).json(response);
  });
}
