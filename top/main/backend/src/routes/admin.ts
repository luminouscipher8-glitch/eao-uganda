import { Router, Response } from 'express';
import { body, param, validationResult, rejectInvalidRequest } from '../middleware/validation.js';
import { randomUUID } from 'node:crypto';
import { SupabaseAuth } from '../middleware/supabaseAuth.js';
import { normalizeProgramIsActive } from '../middleware/programActive.js';
import { ApiResponse, AuthenticatedRequest } from '../types/index.js';
import { supabase } from '../lib/supabase.js';
import { prisma } from '../utils/prismaClient.js';
import { adminFinancialReportRoutes } from './adminFinancialReports.js';
import {
  adminToPrismaEventStatus,
  adminToPrismaEventType,
  mapPrismaEventToAdmin,
  type AdminEventStatus,
  type AdminEventType,
} from '../utils/adminEventContract.js';

const router = Router();

// Apply JWT authentication before admin authorization for all admin routes
router.use(SupabaseAuth.authenticate);
router.use(SupabaseAuth.requireAdmin);
router.use('/financial-reports', adminFinancialReportRoutes);

// Dashboard stats endpoint
router.get('/dashboard/stats', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const [totalPrograms, totalNews, totalContacts, totalDonations, totalVolunteers, contacts, donations, volunteers, programs] = await Promise.all([
      prisma.program.count(), prisma.news.count(), prisma.contact.count(), prisma.donation.count(), prisma.volunteer.count(),
      prisma.contact.findMany({ take: 5, orderBy: { createdAt: 'desc' }, select: { id: true, subject: true, createdAt: true } }),
      prisma.donation.findMany({ take: 5, orderBy: { createdAt: 'desc' }, select: { id: true, amount: true, currency: true, createdAt: true } }),
      prisma.volunteer.findMany({ take: 5, orderBy: { createdAt: 'desc' }, select: { id: true, name: true, createdAt: true } }),
      prisma.program.findMany({ take: 5, orderBy: { createdAt: 'desc' }, select: { id: true, title: true, createdAt: true } }),
    ]);
    const recentActivity = [
      ...contacts.map(x => ({ id: x.id, type: 'contact', message: x.subject, time: x.createdAt.toISOString(), icon: 'mail' })),
      ...donations.map(x => ({ id: x.id, type: 'donation', message: `${x.amount} ${x.currency}`, time: x.createdAt.toISOString(), icon: 'heart' })),
      ...volunteers.map(x => ({ id: x.id, type: 'volunteer', message: x.name, time: x.createdAt.toISOString(), icon: 'user' })),
      ...programs.map(x => ({ id: x.id, type: 'program', message: x.title, time: x.createdAt.toISOString(), icon: 'book' })),
    ].sort((a, b) => b.time.localeCompare(a.time)).slice(0, 10);
    const stats = { totalPrograms, totalNews, totalContacts, totalDonations, totalVolunteers, recentActivity };

    res.json({
      success: true,
      data: stats
    } as ApiResponse);
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch dashboard stats'
    } as ApiResponse);
  }
});

// Programs endpoints
router.get('/programs', async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const programs = await prisma.program.findMany({
      orderBy: { createdAt: 'desc' },
    });

    res.json({ success: true, data: programs } as ApiResponse);
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch programs',
    } as ApiResponse);
  }
});

router.post('/programs', [
  body('title').isString().trim().notEmpty().withMessage('Title is required'),
  body('description').isString().trim().notEmpty().withMessage('Description is required'),
  body('impact').isString().trim().notEmpty().withMessage('Impact description is required'),
  body('category').isString().trim().notEmpty().withMessage('Category is required'),
  body('type').isIn(['EDUCATION', 'MENTORSHIP', 'HEALTH', 'NUTRITION', 'COMMUNITY_DEVELOPMENT', 'ADVOCACY', 'RESEARCH']).withMessage('Valid program type is required'),
  body('start_date').isISO8601().withMessage('Valid start date is required'),
  body('end_date').optional({ nullable: true }).isISO8601().withMessage('End date must be a valid date'),
  body('status').optional().isIn(['PLANNING', 'ACTIVE', 'COMPLETED', 'SUSPENDED', 'CANCELLED']).withMessage('Invalid program status'),
  body('budget').optional({ nullable: true }).isFloat({ min: 0 }).withMessage('Budget must be zero or greater'),
], async (req: AuthenticatedRequest, res: Response) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    res.status(400).json({
      success: false,
      error: 'Invalid program data',
      errors: errors.array(),
    } as ApiResponse);
    return;
  }

  try {
    const {
      title,
      description,
      impact,
      category,
      type,
      start_date,
      end_date,
      status,
      budget,
      location,
      coordinator,
      image,
      goals,
      metrics,
      notes,
    } = req.body;

    const newProgram = await prisma.program.create({
      data: {
        title,
        description,
        impact,
        category,
        image: image || '/images/programs/default.jpg',
        type,
        status: status || 'ACTIVE',
        start_date: new Date(start_date),
        end_date: end_date ? new Date(end_date) : null,
        budget: budget === undefined || budget === null ? null : Number(budget),
        location: location || null,
        coordinator: coordinator || null,
        goals: Array.isArray(goals) ? goals : [],
        metrics: metrics && typeof metrics === 'object' ? metrics : null,
        notes: notes || null,
      },
    });

    res.status(201).json({ success: true, data: newProgram } as ApiResponse);
  } catch (error) {
    console.error('Create program error:', error);
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to create program',
    } as ApiResponse);
  }
});

router.put('/programs/:id', normalizeProgramIsActive, [
  param('id').notEmpty().withMessage('Program ID is required'),
  body('title').optional().isString().trim().notEmpty().withMessage('Title cannot be empty'),
  body('description').optional().isString().trim().notEmpty().withMessage('Description cannot be empty'),
  body('impact').optional().isString().trim().notEmpty().withMessage('Impact cannot be empty'),
  body('category').optional().isString().trim().notEmpty().withMessage('Category cannot be empty'),
  body('type').optional().isIn(['EDUCATION', 'MENTORSHIP', 'HEALTH', 'NUTRITION', 'COMMUNITY_DEVELOPMENT', 'ADVOCACY', 'RESEARCH']).withMessage('Invalid program type'),
  body('start_date').optional().isISO8601().withMessage('Start date must be valid'),
  body('end_date').optional({ nullable: true }).isISO8601().withMessage('End date must be valid'),
  body('status').optional().isIn(['PLANNING', 'ACTIVE', 'COMPLETED', 'SUSPENDED', 'CANCELLED']).withMessage('Invalid program status'),
  body('budget').optional({ nullable: true }).isFloat({ min: 0 }).withMessage('Budget must be zero or greater'),
], async (req: AuthenticatedRequest, res: Response) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    res.status(400).json({
      success: false,
      error: 'Invalid program data',
      errors: errors.array(),
    } as ApiResponse);
    return;
  }

  try {
    const id = req.params.id;
    if (!id) {
      res.status(400).json({ success: false, error: 'Program ID is required' } as ApiResponse);
      return;
    }

    const {
      title,
      description,
      impact,
      category,
      type,
      start_date,
      end_date,
      status,
      is_active,
      budget,
      location,
      coordinator,
      image,
      goals,
      metrics,
      notes,
    } = req.body;

    const updatedProgram = await prisma.program.update({
      where: { id },
      data: {
        ...(title !== undefined && { title }),
        ...(description !== undefined && { description }),
        ...(impact !== undefined && { impact }),
        ...(category !== undefined && { category }),
        ...(type !== undefined && { type }),
        ...(start_date !== undefined && { start_date: new Date(start_date) }),
        ...(end_date !== undefined && { end_date: end_date ? new Date(end_date) : null }),
        ...(status !== undefined && { status }),
        ...(is_active !== undefined && { is_active }),
        ...(budget !== undefined && { budget: budget === null ? null : Number(budget) }),
        ...(location !== undefined && { location: location || null }),
        ...(coordinator !== undefined && { coordinator: coordinator || null }),
        ...(image !== undefined && { image: image || null }),
        ...(goals !== undefined && { goals: Array.isArray(goals) ? goals : [] }),
        ...(metrics !== undefined && { metrics: metrics && typeof metrics === 'object' ? metrics : null }),
        ...(notes !== undefined && { notes: notes || null }),
      },
    });

    res.json({ success: true, data: updatedProgram } as ApiResponse);
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to update program',
    } as ApiResponse);
  }
});

router.delete('/programs/:id', [
  param('id').notEmpty().withMessage('Program ID is required')
], async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = req.params.id;
    if (!id) {
      res.status(400).json({ success: false, error: 'Program ID is required' } as ApiResponse);
      return;
    }

    await prisma.program.update({
      where: { id },
      data: { is_active: false },
    });

    res.json({ success: true, data: null } as ApiResponse<null>);
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to delete program',
    } as ApiResponse);
  }
});

// Events endpoints
router.get('/events', async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const events = await prisma.event.findMany({
      orderBy: { createdAt: 'desc' },
    });
    return res.json({
      success: true,
      data: events.map(mapPrismaEventToAdmin),
    } as ApiResponse);
  } catch (error) {
    console.error('Fetch events error:', error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch events'
    } as ApiResponse);
  }
});

router.post('/events', [
  body('title').isString().trim().notEmpty().withMessage('Title is required'),
  body('description').isString().trim().notEmpty().withMessage('Description is required'),
  body('event_type').isIn(Object.keys(adminToPrismaEventType)).withMessage('Invalid event type'),
  body('event_date').isISO8601().withMessage('Valid event date is required'),
  body('status').optional().isIn(Object.keys(adminToPrismaEventStatus)).withMessage('Invalid event status'),
  body('participants').optional().isInt({ min: 0 }).withMessage('Participants must be zero or greater').toInt(),
  body('funds_raised').optional().isFloat({ min: 0 }).withMessage('Funds raised must be zero or greater').toFloat(),
  body('is_featured').optional().isBoolean().withMessage('Featured must be a boolean').toBoolean(),
], async (req: AuthenticatedRequest, res: Response) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      error: 'Invalid event data',
      errors: errors.array(),
    } as ApiResponse);
  }

  try {
    const { title, description, event_type, event_date, location, participants, funds_raised, image, is_featured, status } = req.body;

    const newEvent = await prisma.event.create({
      data: {
        title,
        description,
        type: adminToPrismaEventType[event_type as AdminEventType],
        event_date: new Date(event_date),
        location: location || '',
        max_attendees: participants ?? null,
        funds_raised: funds_raised ?? 0,
        image: image || '/images/events/default.jpg',
        is_featured: is_featured ?? false,
        status: adminToPrismaEventStatus[(status || 'upcoming') as AdminEventStatus],
        currency: 'UGX',
        skills: [],
      },
    });

    return res.status(201).json({
      success: true,
      data: mapPrismaEventToAdmin(newEvent),
    } as ApiResponse);
  } catch (error) {
    console.error('Create event error:', error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to create event'
    } as ApiResponse);
  }
});

router.put('/events/:id', [
  param('id').notEmpty().withMessage('Event ID is required'),
  body('title').optional().isString().trim().notEmpty().withMessage('Title cannot be empty'),
  body('description').optional().isString().trim().notEmpty().withMessage('Description cannot be empty'),
  body('event_type').optional().isIn(Object.keys(adminToPrismaEventType)).withMessage('Invalid event type'),
  body('event_date').optional().isISO8601().withMessage('Event date must be valid'),
  body('status').optional().isIn(Object.keys(adminToPrismaEventStatus)).withMessage('Invalid event status'),
  body('participants').optional().isInt({ min: 0 }).withMessage('Participants must be zero or greater').toInt(),
  body('funds_raised').optional().isFloat({ min: 0 }).withMessage('Funds raised must be zero or greater').toFloat(),
  body('is_featured').optional().isBoolean().withMessage('Featured must be a boolean').toBoolean(),
], async (req: AuthenticatedRequest, res: Response) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      error: 'Invalid event data',
      errors: errors.array(),
    } as ApiResponse);
  }

  try {
    const { id } = req.params;
    const updates = req.body;

    if (!id) {
      return res.status(400).json({ success: false, error: 'Event ID is required' } as ApiResponse);
    }

    const updatedEvent = await prisma.event.update({
      where: { id },
      data: {
        ...(updates.title !== undefined && { title: updates.title }),
        ...(updates.description !== undefined && { description: updates.description }),
        ...(updates.event_type !== undefined && {
          type: adminToPrismaEventType[updates.event_type as AdminEventType],
        }),
        ...(updates.event_date !== undefined && {
          event_date: new Date(updates.event_date),
        }),
        ...(updates.location !== undefined && { location: updates.location || '' }),
        ...(updates.participants !== undefined && {
          max_attendees: updates.participants,
        }),
        ...(updates.funds_raised !== undefined && {
          funds_raised: updates.funds_raised,
        }),
        ...(updates.image !== undefined && { image: updates.image || null }),
        ...(updates.is_featured !== undefined && {
          is_featured: updates.is_featured,
        }),
        ...(updates.status !== undefined && {
          status: adminToPrismaEventStatus[updates.status as AdminEventStatus],
        }),
      },
    });

    return res.json({
      success: true,
      data: mapPrismaEventToAdmin(updatedEvent),
    } as ApiResponse);
  } catch (error) {
    console.error('Update event error:', error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to update event'
    } as ApiResponse);
  }
});

router.delete('/events/:id', [
  param('id').notEmpty().withMessage('Event ID is required')
], async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;

    if (!id) {
      return res.status(400).json({ success: false, error: 'Event ID is required' } as ApiResponse);
    }

    await prisma.event.delete({ where: { id } });

    return res.json({
      success: true,
      data: null
    } as ApiResponse);
  } catch (error) {
    console.error('Delete event error:', error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to delete event'
    } as ApiResponse);
  }
});

// News endpoints
router.get('/news', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { data: news, error } = await supabase
      .from('news')
      .select('*')
      .order('createdAt', { ascending: false });

    if (error) {
      console.error('Database error:', error);
      return res.status(500).json({
        success: false,
        error: error.message
      } as ApiResponse);
    }

    return res.json({
      success: true,
      data: news || []
    } as ApiResponse);
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch news'
    } as ApiResponse);
  }
});

router.post('/news', [
  body('title').notEmpty().withMessage('Title is required'),
  body('content').notEmpty().withMessage('Content is required'),
  body('excerpt').notEmpty().withMessage('Excerpt is required'),
  body('status').isIn(['draft', 'published']).withMessage('Status must be draft or published'),
  body('published_at').optional({ nullable: true }).isISO8601(),
], rejectInvalidRequest, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { title, content, excerpt, featured_image, status, published_at } = req.body;

    const { data: newNews, error } = await supabase
      .from('news')
      .insert({
        id: randomUUID(),
        title,
        content,
        excerpt,
        featured_image: featured_image || null,
        status,
        published_at: status === 'published' ? (published_at || new Date().toISOString()) : null,
        updatedAt: new Date().toISOString()
      })
      .select()
      .single();

    if (error) {
      console.error('Database error:', error);
      return res.status(500).json({
        success: false,
        error: error.message
      } as ApiResponse);
    }

    return res.status(201).json({
      success: true,
      data: newNews
    } as ApiResponse);
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to create news'
    } as ApiResponse);
  }
});

// GET individual news item
router.get('/news/:id', [
  param('id').notEmpty().withMessage('News ID is required')
], async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;

    const { data: news, error } = await supabase
      .from('news')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      console.error('Database error:', error);
      return res.status(500).json({
        success: false,
        error: error.message
      } as ApiResponse);
    }

    return res.json({
      success: true,
      data: news
    } as ApiResponse);
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch news item'
    } as ApiResponse);
  }
});

// PUT update news item
router.put('/news/:id', [
  param('id').notEmpty().withMessage('News ID is required'),
  body('title').optional().notEmpty().withMessage('Title cannot be empty'),
  body('content').optional().notEmpty().withMessage('Content cannot be empty'),
  body('status').optional().isIn(['draft', 'published']),
  body('published_at').optional({ nullable: true }).isISO8601(),
], rejectInvalidRequest, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { title, content, excerpt, featured_image, status, published_at } = req.body;
    const updates = Object.fromEntries(Object.entries({ title, content, excerpt, featured_image, status, published_at }).filter(([, value]) => value !== undefined));
    if (status === 'published' && published_at === undefined) updates.published_at = new Date().toISOString();
    if (status === 'draft') updates.published_at = null;

    const { data: updatedNews, error } = await supabase
      .from('news')
      .update({
        ...updates,
        updatedAt: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      console.error('Database error:', error);
      return res.status(500).json({
        success: false,
        error: error.message
      } as ApiResponse);
    }

    return res.json({
  success: true,
  data: updatedNews
} as ApiResponse);
  } catch (error) {
    return res.status(500).json({
  success: false,
  error: error instanceof Error ? error.message : 'Failed to update news'
} as ApiResponse);
  }
});

// DELETE news item
router.delete('/news/:id', [
  param('id').notEmpty().withMessage('News ID is required')
], async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;

    const { error } = await supabase
      .from('news')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('Database error:', error);
      return res.status(500).json({
        success: false,
        error: error.message
      } as ApiResponse);
    }

    return res.json({
  success: true,
  data: null
} as ApiResponse);
  } catch (error) {
    return res.status(500).json({
  success: false,
  error: error instanceof Error ? error.message : 'Failed to delete news'
} as ApiResponse);
  }
});

// Contacts endpoint
router.get('/contacts', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { data: contacts, error } = await supabase
      .from('contacts')
      .select('*')
      .order('createdAt', { ascending: false });

    if (error) {
      console.error('Database error:', error);
      return res.status(500).json({
        success: false,
        error: error.message
      } as ApiResponse);
    }

    return res.json({
      success: true,
      data: contacts || []
    } as ApiResponse);
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch contacts'
    } as ApiResponse);
  }
});

router.patch('/contacts/:id/status', [
  param('id').notEmpty().withMessage('Contact ID is required'),
  body('status').isIn(['new', 'in_progress', 'resolved', 'closed']).withMessage('Invalid status'),
], rejectInvalidRequest, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const { data: updatedContact, error } = await supabase
      .from('contacts')
      .update({
        status: status === 'new' ? 'PENDING' : status.toUpperCase(),
        updatedAt: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      console.error('Database error:', error);
      return res.status(500).json({
        success: false,
        error: error.message
      } as ApiResponse);
    }

    return res.json({
      success: true,
      data: updatedContact
    } as ApiResponse);
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to update contact status'
    } as ApiResponse);
  }
});

// School Building endpoints
router.get('/school-building', async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const phases = await prisma.schoolBuilding.findMany({
      orderBy: { createdAt: 'desc' },
    });

    return res.json({
      success: true,
      data: phases
    } as ApiResponse);
  } catch (error) {
    console.error('Fetch school building phases error:', error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch school building phases'
    } as ApiResponse);
  }
});

router.post('/school-building', [
  body('title').isString().trim().notEmpty().withMessage('Title is required'),
  body('description').isString().trim().notEmpty().withMessage('Description is required'),
  body('phase').isString().trim().notEmpty().withMessage('Phase is required'),
  body('status').optional().isIn(['pending', 'in_progress', 'completed', 'delayed']).withMessage('Invalid status'),
  body('start_date').optional({ checkFalsy: true, nullable: true }).isISO8601().withMessage('Start date must be valid'),
  body('end_date').optional({ checkFalsy: true, nullable: true }).isISO8601().withMessage('End date must be valid'),
  body('budget').optional({ nullable: true }).isFloat({ min: 0 }).withMessage('Budget must be zero or greater').toFloat(),
  body('progress_percentage').optional().isInt({ min: 0, max: 100 }).withMessage('Progress must be between 0 and 100').toInt(),
  body('target_amount').optional().isFloat({ min: 0 }).withMessage('Target amount must be positive').toFloat(),
  body('raised_amount').optional().isFloat({ min: 0 }).withMessage('Raised amount must be positive').toFloat(),
  body('currency').optional().isLength({ min: 3, max: 3 }).withMessage('Currency must be 3 characters'),
  body('is_featured').optional().isBoolean().withMessage('Featured must be a boolean').toBoolean(),
], async (req: AuthenticatedRequest, res: Response) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      error: 'Invalid school-building phase data',
      errors: errors.array(),
    } as ApiResponse);
  }

  try {
    const {
      title,
      description,
      phase,
      status,
      start_date,
      end_date,
      budget,
      progress_percentage,
      target_amount,
      raised_amount,
      currency,
      image,
      is_featured,
    } = req.body;

    const newPhase = await prisma.schoolBuilding.create({
      data: {
        title,
        description,
        phase,
        status: status || 'pending',
        start_date: start_date ? new Date(start_date) : null,
        end_date: end_date ? new Date(end_date) : null,
        budget: budget ?? 0,
        progress_percentage: progress_percentage ?? 0,
        target_amount: target_amount ?? 0,
        raised_amount: raised_amount ?? 0,
        currency: currency || 'UGX',
        image: image || '/images/school-building/default.jpg',
        is_featured: is_featured ?? false,
      },
    });

    return res.status(201).json({
      success: true,
      data: newPhase
    } as ApiResponse);
  } catch (error) {
    console.error('Create school building phase error:', error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to create school building phase'
    } as ApiResponse);
  }
});

router.put('/school-building/:id', [
  param('id').notEmpty().withMessage('School building ID is required'),
  body('title').optional().isString().trim().notEmpty().withMessage('Title cannot be empty'),
  body('description').optional().isString().trim().notEmpty().withMessage('Description cannot be empty'),
  body('phase').optional().isString().trim().notEmpty().withMessage('Phase cannot be empty'),
  body('status').optional().isIn(['pending', 'in_progress', 'completed', 'delayed']).withMessage('Invalid status'),
  body('start_date').optional({ checkFalsy: true, nullable: true }).isISO8601().withMessage('Start date must be valid'),
  body('end_date').optional({ checkFalsy: true, nullable: true }).isISO8601().withMessage('End date must be valid'),
  body('budget').optional({ nullable: true }).isFloat({ min: 0 }).withMessage('Budget must be zero or greater').toFloat(),
  body('progress_percentage').optional().isInt({ min: 0, max: 100 }).withMessage('Progress must be between 0 and 100').toInt(),
  body('progress').optional().isInt({ min: 0, max: 100 }).withMessage('Progress must be between 0 and 100').toInt(),
  body('target_amount').optional().isFloat({ min: 0 }).withMessage('Target amount must be positive').toFloat(),
  body('raised_amount').optional().isFloat({ min: 0 }).withMessage('Raised amount must be positive').toFloat(),
  body('currency').optional().isLength({ min: 3, max: 3 }).withMessage('Currency must be 3 characters'),
  body('is_featured').optional().isBoolean().withMessage('Featured must be a boolean').toBoolean(),
], async (req: AuthenticatedRequest, res: Response) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      error: 'Invalid school-building phase data',
      errors: errors.array(),
    } as ApiResponse);
  }

  try {
    const { id } = req.params;
    const updates = req.body;

    if (!id) {
      return res.status(400).json({ success: false, error: 'School building ID is required' } as ApiResponse);
    }

    const progress = updates.progress_percentage !== undefined
      ? updates.progress_percentage
      : updates.progress;
    const updatedPhase = await prisma.schoolBuilding.update({
      where: { id },
      data: {
        ...(updates.title !== undefined && { title: updates.title }),
        ...(updates.description !== undefined && { description: updates.description }),
        ...(updates.phase !== undefined && { phase: updates.phase }),
        ...(updates.status !== undefined && { status: updates.status }),
        ...(updates.start_date !== undefined && {
          start_date: updates.start_date ? new Date(updates.start_date) : null,
        }),
        ...(updates.end_date !== undefined && {
          end_date: updates.end_date ? new Date(updates.end_date) : null,
        }),
        ...(updates.budget !== undefined && { budget: updates.budget }),
        ...(progress !== undefined && { progress_percentage: progress }),
        ...(updates.target_amount !== undefined && { target_amount: updates.target_amount }),
        ...(updates.raised_amount !== undefined && { raised_amount: updates.raised_amount }),
        ...(updates.currency !== undefined && { currency: updates.currency }),
        ...(updates.image !== undefined && { image: updates.image || null }),
        ...(updates.is_featured !== undefined && { is_featured: updates.is_featured }),
      },
    });

    return res.json({
      success: true,
      data: updatedPhase
    } as ApiResponse);
  } catch (error) {
    console.error('Update school building phase error:', error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to update school building phase'
    } as ApiResponse);
  }
});

router.delete('/school-building/:id', [
  param('id').notEmpty().withMessage('School building ID is required')
], async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;

    if (!id) {
      return res.status(400).json({ success: false, error: 'School building ID is required' } as ApiResponse);
    }

    await prisma.schoolBuilding.delete({ where: { id } });

    return res.json({
      success: true,
      data: null
    } as ApiResponse);
  } catch (error) {
    console.error('Delete school building phase error:', error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to delete school building phase'
    } as ApiResponse);
  }
});

// Donations endpoint
router.get('/donations', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { data: donations, error } = await supabase
      .from('donations')
      .select('*')
      .order('createdAt', { ascending: false });

    if (error) {
      console.error('Database error:', error);
      return res.status(500).json({
        success: false,
        error: error.message
      } as ApiResponse);
    }

    return res.json({
      success: true,
      data: donations || []
    } as ApiResponse);
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch donations'
    } as ApiResponse);
  }
});

// Donation status update endpoint
router.patch('/donations/:id/status', [
  param('id').notEmpty().withMessage('Donation ID is required'),
  body('status').isIn(['pending', 'completed', 'failed', 'refunded']).withMessage('Invalid status'),
], rejectInvalidRequest, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const existing = await prisma.donation.findUnique({ where: { id: id! }, select: { payment_id: true } });
    if (!existing) return res.status(404).json({ success: false, error: 'Donation not found' });
    if (existing.payment_id) return res.status(409).json({ success: false, error: 'Payment-linked donation status must be reconciled with the provider' });
    const { data: updatedDonation, error } = await supabase
      .from('donations')
      .update({
        status: status.toUpperCase(),
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      console.error('Database error:', error);
      return res.status(500).json({
        success: false,
        error: error.message
      } as ApiResponse);
    }

    return res.json({
  success: true,
  data: updatedDonation
} as ApiResponse);
  } catch (error) {
    return res.status(500).json({
  success: false,
  error: error instanceof Error ? error.message : 'Failed to update donation status'
} as ApiResponse);
  }
});

// Volunteers endpoint
router.get('/volunteers', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { data: volunteers, error } = await supabase
      .from('volunteers')
      .select('*')
      .order('createdAt', { ascending: false });

    if (error) {
      console.error('Database error:', error);
      return res.status(500).json({
        success: false,
        error: error.message
      } as ApiResponse);
    }

    return res.json({
      success: true,
      data: volunteers || []
    } as ApiResponse);
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch volunteers'
    } as ApiResponse);
  }
});

router.patch('/volunteers/:id/status', [
  param('id').notEmpty().withMessage('Volunteer ID is required'),
  body('status').isIn(['pending', 'approved', 'rejected', 'active', 'inactive', 'suspended', 'terminated']).withMessage('Invalid status'),
], rejectInvalidRequest, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const { data: updatedVolunteer, error } = await supabase
      .from('volunteers')
      .update({
        status: status.toUpperCase(),
        ...(status === 'approved' ? { approved_date: new Date().toISOString() } : {}),
        updatedAt: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      console.error('Database error:', error);
      return res.status(500).json({
        success: false,
        error: error.message
      } as ApiResponse);
    }

    return res.json({
      success: true,
      data: updatedVolunteer
    } as ApiResponse);
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to update volunteer status'
    } as ApiResponse);
  }
});

// Event status update endpoint
router.patch('/events/:id/status', [
  param('id').notEmpty().withMessage('Event ID is required'),
  body('status').isIn(Object.keys(adminToPrismaEventStatus)).withMessage('Invalid status'),
], async (req: AuthenticatedRequest, res: Response) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      error: 'Invalid event status',
      errors: errors.array(),
    } as ApiResponse);
  }

  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!id) {
      return res.status(400).json({ success: false, error: 'Event ID is required' } as ApiResponse);
    }

    const updatedEvent = await prisma.event.update({
      where: { id },
      data: {
        status: adminToPrismaEventStatus[status as AdminEventStatus],
      },
    });

    return res.json({
      success: true,
      data: mapPrismaEventToAdmin(updatedEvent),
    } as ApiResponse);
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to update event status'
    } as ApiResponse);
  }
});

// Success Stories endpoints
router.get('/success-stories', async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const stories = await prisma.successStory.findMany({
      orderBy: { createdAt: 'desc' },
    });

    return res.json({
      success: true,
      data: stories
    } as ApiResponse);
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch success stories'
    } as ApiResponse);
  }
});

router.post('/success-stories', [
  body('student_name').isString().trim().notEmpty().withMessage('Student name is required'),
  body('age').optional({ nullable: true }).isInt({ min: 0 }).withMessage('Age must be a positive number').toInt(),
  body('story').isString().trim().notEmpty().withMessage('Story is required'),
  body('impact').isString().trim().notEmpty().withMessage('Impact is required'),
  body('category').optional().isIn(['education', 'community', 'volunteer']).withMessage('Invalid category'),
  body('status').optional().isIn(['draft', 'published', 'archived']).withMessage('Invalid status'),
  body('is_featured').optional().isBoolean().withMessage('Featured must be a boolean').toBoolean(),
], async (req: AuthenticatedRequest, res: Response) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      error: 'Invalid success story data',
      errors: errors.array(),
    } as ApiResponse);
  }

  try {
    const { student_name, age, story, impact, category, image, is_featured, status } = req.body;

    const newStory = await prisma.successStory.create({
      data: {
        student_name,
        age: age ?? null,
        story,
        impact,
        category: category || 'education',
        image: image || '/images/success-stories/default.jpg',
        is_featured: is_featured ?? false,
        ...(status !== undefined && { status }),
      },
    });

    return res.status(201).json({
      success: true,
      data: newStory
    } as ApiResponse);
  } catch (error) {
    console.error('Create success story error:', error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to create success story'
    } as ApiResponse);
  }
});

router.put('/success-stories/:id', [
  param('id').notEmpty().withMessage('Success story ID is required'),
  body('student_name').optional().isString().trim().notEmpty().withMessage('Student name cannot be empty'),
  body('age').optional({ nullable: true }).isInt({ min: 0 }).withMessage('Age must be a positive number').toInt(),
  body('story').optional().isString().trim().notEmpty().withMessage('Story cannot be empty'),
  body('impact').optional().isString().trim().notEmpty().withMessage('Impact cannot be empty'),
  body('category').optional().isIn(['education', 'community', 'volunteer']).withMessage('Invalid category'),
  body('status').optional().isIn(['draft', 'published', 'archived']).withMessage('Invalid status'),
  body('is_featured').optional().isBoolean().withMessage('Featured must be a boolean').toBoolean(),
], async (req: AuthenticatedRequest, res: Response) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      error: 'Invalid success story data',
      errors: errors.array(),
    } as ApiResponse);
  }

  try {
    const { id } = req.params;
    const updates = req.body;

    if (!id) {
      return res.status(400).json({ success: false, error: 'Success story ID is required' } as ApiResponse);
    }

    const updatedStory = await prisma.successStory.update({
      where: { id },
      data: {
        ...(updates.student_name !== undefined && { student_name: updates.student_name }),
        ...(updates.age !== undefined && { age: updates.age }),
        ...(updates.story !== undefined && { story: updates.story }),
        ...(updates.impact !== undefined && { impact: updates.impact }),
        ...(updates.category !== undefined && { category: updates.category }),
        ...(updates.image !== undefined && { image: updates.image || null }),
        ...(updates.is_featured !== undefined && { is_featured: updates.is_featured }),
        ...(updates.status !== undefined && { status: updates.status }),
      },
    });

    return res.json({
      success: true,
      data: updatedStory
    } as ApiResponse);
  } catch (error) {
    console.error('Update success story error:', error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to update success story'
    } as ApiResponse);
  }
});

router.delete('/success-stories/:id', [
  param('id').notEmpty().withMessage('Success story ID is required')
], async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;

    if (!id) {
      return res.status(400).json({ success: false, error: 'Success story ID is required' } as ApiResponse);
    }

    await prisma.successStory.delete({ where: { id } });

    return res.json({
      success: true,
      data: null
    } as ApiResponse);
  } catch (error) {
    console.error('Delete success story error:', error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to delete success story'
    } as ApiResponse);
  }
});

// Success story status update endpoint
router.patch('/success-stories/:id/status', [
  param('id').notEmpty().withMessage('Success story ID is required'),
  body('status').isIn(['draft', 'published', 'archived']).withMessage('Invalid status'),
], async (req: AuthenticatedRequest, res: Response) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      error: 'Invalid success story status',
      errors: errors.array(),
    } as ApiResponse);
  }

  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!id) {
      return res.status(400).json({ success: false, error: 'Success story ID is required' } as ApiResponse);
    }

    const updatedStory = await prisma.successStory.update({
      where: { id },
      data: { status },
    });

    return res.json({
      success: true,
      data: updatedStory
    } as ApiResponse);
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to update success story status'
    } as ApiResponse);
  }
});

// Success story featured toggle endpoint
router.patch('/success-stories/:id/featured', [
  param('id').notEmpty().withMessage('Success story ID is required'),
], async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;

    if (!id) {
      return res.status(400).json({ success: false, error: 'Success story ID is required' } as ApiResponse);
    }

    const currentStory = await prisma.successStory.findUnique({
      where: { id },
      select: { is_featured: true },
    });
    if (!currentStory) {
      return res.status(404).json({ success: false, error: 'Success story not found' } as ApiResponse);
    }

    const updatedStory = await prisma.successStory.update({
      where: { id },
      data: { is_featured: !currentStory.is_featured },
    });

    return res.json({
      success: true,
      data: updatedStory
    } as ApiResponse);
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to toggle success story featured status'
    } as ApiResponse);
  }
});

// School Building progress update endpoint
router.patch('/school-building/:id/progress', [
  param('id').notEmpty().withMessage('School building ID is required'),
  body('progress_percentage').isInt({ min: 0, max: 100 }).withMessage('Progress must be between 0 and 100'),
], async (req: AuthenticatedRequest, res: Response) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      error: 'Invalid school-building progress',
      errors: errors.array(),
    } as ApiResponse);
  }

  try {
    const { id } = req.params;
    const { progress_percentage } = req.body;

    if (!id) {
      return res.status(400).json({ success: false, error: 'School building ID is required' } as ApiResponse);
    }

    const updatedPhase = await prisma.schoolBuilding.update({
      where: { id },
      data: { progress_percentage },
    });

    return res.json({
      success: true,
      data: updatedPhase
    } as ApiResponse);
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to update school building progress'
    } as ApiResponse);
  }
});

export { router as adminRoutes };
