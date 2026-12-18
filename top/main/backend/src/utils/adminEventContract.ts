import type { Event as PrismaEvent } from '@prisma/client';

export type AdminEventType =
  | 'run'
  | 'celebration'
  | 'fundraiser'
  | 'corporate'
  | 'volunteer_orientation'
  | 'community_service'
  | 'training'
  | 'awareness_campaign'
  | 'recruitment_drive';

export type AdminEventStatus =
  | 'planning'
  | 'upcoming'
  | 'ongoing'
  | 'completed'
  | 'cancelled'
  | 'postponed';

export const adminToPrismaEventType: Record<AdminEventType, PrismaEvent['type']> = {
  run: 'RUN',
  celebration: 'CELEBRATION',
  fundraiser: 'FUNDRAISING',
  corporate: 'MEETING',
  volunteer_orientation: 'VOLUNTEER_ORIENTATION',
  community_service: 'COMMUNITY_SERVICE',
  training: 'TRAINING',
  awareness_campaign: 'AWARENESS_CAMPAIGN',
  recruitment_drive: 'RECRUITMENT_DRIVE',
};

export const adminToPrismaEventStatus: Record<AdminEventStatus, PrismaEvent['status']> = {
  planning: 'PLANNING',
  upcoming: 'SCHEDULED',
  ongoing: 'IN_PROGRESS',
  completed: 'COMPLETED',
  cancelled: 'CANCELLED',
  postponed: 'POSTPONED',
};

const prismaToAdminEventType: Record<PrismaEvent['type'], AdminEventType> = {
  RUN: 'run',
  CELEBRATION: 'celebration',
  FUNDRAISING: 'fundraiser',
  MEETING: 'corporate',
  VOLUNTEER_ORIENTATION: 'volunteer_orientation',
  COMMUNITY_SERVICE: 'community_service',
  TRAINING: 'training',
  AWARENESS_CAMPAIGN: 'awareness_campaign',
  RECRUITMENT_DRIVE: 'recruitment_drive',
};

const prismaToAdminEventStatus: Record<PrismaEvent['status'], AdminEventStatus> = {
  PLANNING: 'planning',
  SCHEDULED: 'upcoming',
  IN_PROGRESS: 'ongoing',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
  POSTPONED: 'postponed',
};

export type AdminEvent = {
  id: string;
  title: string;
  description: string;
  event_type: AdminEventType;
  event_date: string;
  location: string;
  participants: number;
  funds_raised: number;
  image: string;
  is_featured: boolean;
  status: AdminEventStatus;
  currency: string;
  created_at: string;
  updated_at: string;
};

export function mapPrismaEventToAdmin(event: PrismaEvent): AdminEvent {
  return {
    id: event.id,
    title: event.title,
    description: event.description,
    event_type: prismaToAdminEventType[event.type],
    event_date: event.event_date.toISOString(),
    location: event.location,
    participants: event.max_attendees ?? 0,
    funds_raised: event.funds_raised ?? 0,
    image: event.image ?? '/images/events/default.jpg',
    is_featured: event.is_featured,
    status: prismaToAdminEventStatus[event.status],
    currency: event.currency ?? 'UGX',
    created_at: event.createdAt.toISOString(),
    updated_at: event.updatedAt.toISOString(),
  };
}
