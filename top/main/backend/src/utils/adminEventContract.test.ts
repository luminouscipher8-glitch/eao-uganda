import { describe, expect, it } from 'vitest';
import {
  adminToPrismaEventStatus,
  adminToPrismaEventType,
  mapPrismaEventToAdmin,
} from './adminEventContract.js';

describe('admin event contract', () => {
  it('maps every admin event type and status to Prisma enums', () => {
    expect(adminToPrismaEventType).toEqual({
      run: 'RUN',
      celebration: 'CELEBRATION',
      fundraiser: 'FUNDRAISING',
      corporate: 'MEETING',
      volunteer_orientation: 'VOLUNTEER_ORIENTATION',
      community_service: 'COMMUNITY_SERVICE',
      training: 'TRAINING',
      awareness_campaign: 'AWARENESS_CAMPAIGN',
      recruitment_drive: 'RECRUITMENT_DRIVE',
    });
    expect(adminToPrismaEventStatus).toEqual({
      planning: 'PLANNING',
      upcoming: 'SCHEDULED',
      ongoing: 'IN_PROGRESS',
      completed: 'COMPLETED',
      cancelled: 'CANCELLED',
      postponed: 'POSTPONED',
    });
  });

  it('returns the admin API shape without losing Prisma event fields', () => {
    const date = new Date('2030-01-02T03:04:05.000Z');
    const result = mapPrismaEventToAdmin({
      id: 'event-1',
      title: 'Community run',
      description: 'A fundraising run',
      type: 'RUN',
      event_date: date,
      end_date: null,
      location: 'Kampala',
      max_attendees: 30,
      current_attendees: 20,
      image: null,
      status: 'SCHEDULED',
      is_public: true,
      registration_required: true,
      registration_deadline: null,
      cost: null,
      funds_raised: 125000,
      currency: null,
      skills: [],
      is_featured: true,
      notes: null,
      createdAt: date,
      updatedAt: date,
    });

    expect(result).toEqual({
      id: 'event-1',
      title: 'Community run',
      description: 'A fundraising run',
      event_type: 'run',
      event_date: date.toISOString(),
      location: 'Kampala',
      participants: 30,
      funds_raised: 125000,
      image: '/images/events/default.jpg',
      is_featured: true,
      status: 'upcoming',
      currency: 'UGX',
      created_at: date.toISOString(),
      updated_at: date.toISOString(),
    });
  });
});
