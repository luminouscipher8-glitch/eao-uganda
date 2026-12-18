CREATE TABLE "team_members" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "bio" TEXT NOT NULL,
    "image" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "team_members_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "timeline_events" (
    "id" TEXT NOT NULL,
    "year" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "image" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "timeline_events_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "team_members" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "timeline_events" ENABLE ROW LEVEL SECURITY;

INSERT INTO "team_members" ("id", "name", "role", "bio", "sort_order", "is_active", "updatedAt")
VALUES
  ('about-team-sarah', 'Dr. Sarah Nakato', 'Executive Director', 'Passionate educator with 15+ years of experience in child development and NGO management across East Africa.', 0, true, CURRENT_TIMESTAMP),
  ('about-team-james', 'James Okello', 'Board Chairman', 'Former education minister with deep commitment to transforming Uganda''s education system and supporting vulnerable children.', 1, true, CURRENT_TIMESTAMP),
  ('about-team-grace', 'Grace Nambi', 'Programs Director', 'Social worker specializing in child welfare and community development with extensive field experience in rural Uganda.', 2, true, CURRENT_TIMESTAMP),
  ('about-team-david', 'David Musoke', 'Finance Director', 'Certified accountant ensuring transparency and accountability in all financial operations and donor fund management.', 3, true, CURRENT_TIMESTAMP),
  ('about-team-rebecca', 'Rebecca Atim', 'Community Outreach Coordinator', 'Grassroots organizer building strong relationships with communities and families across 12 districts in Uganda.', 4, true, CURRENT_TIMESTAMP),
  ('about-team-peter', 'Peter Ssemakula', 'Education Advisor', 'Retired headmaster with 30 years of teaching experience, providing strategic guidance on educational programs.', 5, true, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "timeline_events" ("id", "year", "title", "description", "sort_order", "is_active", "updatedAt")
VALUES
  ('about-timeline-2016', '2016', 'Foundation', 'Educate an Orphan Uganda was founded by a group of passionate educators and community leaders who witnessed the devastating impact of the education gap on vulnerable children.', 0, true, CURRENT_TIMESTAMP),
  ('about-timeline-today', 'Today', 'Today', 'Our dedicated team of staff and volunteers continues working every day to expand our impact across Uganda.', 1, true, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;
