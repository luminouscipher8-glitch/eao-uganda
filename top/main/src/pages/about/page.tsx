import { Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import OptimizedImage from '../../components/common/OptimizedImage.tsx';
import {
  getImpactStats,
  getAboutContent,
  type ImpactStats,
  type TeamMember,
  type TimelineEvent,
} from '../../services/api.ts';

export default function AboutPage() {
  const [impact, setImpact] = useState<ImpactStats | null>(null);
  const [boardMembers, setBoardMembers] = useState<TeamMember[]>([]);
  const [timeline, setTimeline] = useState<TimelineEvent[]>([]);
  const [activeBoardMember, setActiveBoardMember] = useState<number | null>(null);

  useEffect(() => {
    getImpactStats()
      .then(response => {
        if (response.success && response.data) {
          setImpact(response.data);
        }
      })
      .catch(error => {
        console.warn('Unable to load About page impact statistics:', error);
      });

    getAboutContent()
      .then(response => {
        if (response.success && response.data) {
          setBoardMembers(response.data.teamMembers);
          setTimeline(response.data.timelineEvents);
        }
      })
      .catch(error => {
        console.warn('Unable to load About page content:', error);
      });
  }, []);

  const fallbackBoardMembers = [
    {
      name: 'Dr. Sarah Nakato',
      role: 'Executive Director',
      bio: 'Passionate educator with 15+ years of experience in child development and NGO management across East Africa.',
      image:
        'https://public.readdy.ai/ai/img_res/f12c8ec9405299ad66385e54318f228d.jpg',
    },
    {
      name: 'James Okello',
      role: 'Board Chairman',
      bio: "Former education minister with deep commitment to transforming Uganda's education system and supporting vulnerable children.",
      image:
        'https://readdy.ai/api/search-image?query=professional%20portrait%20of%20distinguished%20African%20man%20board%20chairman%20in%20formal%20suit%2C%20confident%20expression%2C%20office%20background%2C%20professional%20headshot%20photography%2C%20authentic%20Ugandan%20leader%2C%20experienced%20and%20trustworthy%20appearance&width=400&height=400&seq=board-member-002&orientation=squarish',
    },
    {
      name: 'Grace Nambi',
      role: 'Programs Director',
      bio: 'Social worker specializing in child welfare and community development with extensive field experience in rural Uganda.',
      image:
        'https://readdy.ai/api/search-image?query=professional%20portrait%20of%20warm%20African%20woman%20programs%20director%20in%20smart%20casual%20attire%2C%20friendly%20smile%2C%20natural%20office%20lighting%2C%20professional%20headshot%20photography%2C%20authentic%20Ugandan%20professional%2C%20compassionate%20and%20dedicated&width=400&height=400&seq=board-member-003&orientation=squarish',
    },
    {
      name: 'David Musoke',
      role: 'Finance Director',
      bio: 'Certified accountant ensuring transparency and accountability in all financial operations and donor fund management.',
      image:
        'https://readdy.ai/api/search-image?query=professional%20portrait%20of%20serious%20African%20man%20finance%20director%20in%20business%20suit%2C%20professional%20demeanor%2C%20office%20setting%2C%20professional%20headshot%20photography%2C%20authentic%20Ugandan%20professional%2C%20trustworthy%20and%20detail-oriented&width=400&height=400&seq=board-member-004&orientation=squarish',
    },
    {
      name: 'Rebecca Atim',
      role: 'Community Outreach Coordinator',
      bio: 'Grassroots organizer building strong relationships with communities and families across 12 districts in Uganda.',
      image:
        'https://readdy.ai/api/search-image?query=professional%20portrait%20of%20energetic%20African%20woman%20community%20coordinator%20in%20colorful%20professional%20attire%2C%20bright%20smile%2C%20natural%20setting%2C%20professional%20headshot%20photography%2C%20authentic%20Ugandan%20professional%2C%20warm%20and%20engaging&width=400&height=400&seq=board-member-005&orientation=squarish',
    },
    {
      name: 'Peter Ssemakula',
      role: 'Education Advisor',
      bio: 'Retired headmaster with 30 years of teaching experience, providing strategic guidance on educational programs.',
      image:
        'https://readdy.ai/api/search-image?query=professional%20portrait%20of%20wise%20African%20man%20education%20advisor%20in%20smart%20casual%20attire%2C%20gentle%20smile%2C%20library%20or%20classroom%20background%2C%20professional%20headshot%20photography%2C%20authentic%20Ugandan%20educator%2C%20experienced%20and%20knowledgeable&width=400&height=400&seq=board-member-006&orientation=squarish',
    },
  ];

  const fallbackTimeline = [
    {
      year: '2016',
      title: 'Foundation',
      description:
        'Educate an Orphan Uganda was founded by a group of passionate educators and community leaders who witnessed the devastating impact of the education gap on vulnerable children.',
      image:
        'https://readdy.ai/api/search-image?query=small%20group%20of%20African%20educators%20and%20community%20leaders%20meeting%20together%20planning%20education%20initiative%2C%20hopeful%20beginning%2C%20simple%20office%20setting%2C%20documentary%20photography%20style%2C%20authentic%20Ugandan%20community%20organizing%2C%20warm%20natural%20lighting&width=600&height=400&seq=timeline-2016-001&orientation=landscape',
    },
    {
      year: 'Today',
      title: 'Today',
      description:
        impact?.hasImpactData
          ? `We now support ${impact.childrenEducated.toLocaleString()} children across ${impact.districts} districts, with a dedicated team of staff and volunteers working tirelessly to expand our impact every day.`
          : 'Our dedicated team of staff and volunteers continues working every day to expand our impact across Uganda.',
      image:
        'https://readdy.ai/api/search-image?query=modern%20vibrant%20scene%20of%20Ugandan%20students%20learning%20with%20tablets%20and%20books%20in%20well-equipped%20classroom%2C%20engaged%20teacher%2C%20contemporary%20educational%20setting%2C%20natural%20lighting%2C%20professional%20photography%20showing%20current%20state%20of%20thriving%20program&width=600&height=400&seq=timeline-2024-001&orientation=landscape',
    },
  ];

  const displayBoardMembers =
    boardMembers.length > 0 ? boardMembers : fallbackBoardMembers;
  const displayTimeline =
    timeline.length > 0 ? timeline : fallbackTimeline;

  const values = [
    {
      icon: 'ri-book-open-line',
      title: 'Education First',
      description:
        'We believe education is the most powerful tool for breaking the cycle of poverty and transforming communities.',
    },
    {
      icon: 'ri-shield-check-line',
      title: 'Integrity',
      description:
        'We operate with complete transparency and accountability in all our programs and financial operations.',
    },
    {
      icon: 'ri-eye-line',
      title: 'Transparency',
      description:
        "Every donor deserves to know exactly how their contribution is making a difference in children's lives.",
    },
    {
      icon: 'ri-heart-line',
      title: 'Compassion',
      description:
        'We treat every child with dignity, respect, and the love they deserve as they pursue their educational dreams.',
    },
  ];

  return (
    <div className="pt-20">
      <div className="min-h-screen bg-white">
        {/* Hero Section */}
        <section
          className="bg-[#f7f3e8] px-3 py-3 sm:px-5 sm:py-5 lg:min-h-[680px]"
          aria-labelledby="about-hero-heading"
        >
          <div className="mx-auto grid max-w-[88rem] overflow-hidden rounded-[1.25rem] bg-white shadow-[0_20px_60px_-30px_rgba(15,90,82,0.35)] lg:min-h-[640px] lg:grid-cols-[43%_57%] lg:rounded-[2rem]">
            <div className="order-2 flex items-center bg-[#f7f3e8] px-5 py-8 sm:px-8 sm:py-10 lg:order-1 lg:px-12 lg:py-14 xl:px-16">
              <div className="w-full max-w-xl">
                <div className="mb-7 flex items-center justify-between gap-4">
                  <img
                    src="/images/web-logo.png"
                    alt="Educate an Orphan Uganda"
                    className="h-16 w-16 object-contain sm:h-20 sm:w-20"
                  />
                  <span className="rounded-full border border-teal-700/15 bg-white px-4 py-2 text-xs font-bold uppercase tracking-[0.18em] text-teal-800 shadow-sm sm:text-sm">
                    Est. 2016
                  </span>
                </div>

                <p className="mb-3 text-xs font-bold uppercase tracking-[0.22em] text-amber-600 sm:text-sm">
                  Our purpose
                </p>
                <h1
                  id="about-hero-heading"
                  className="text-balance text-[2.35rem] font-bold leading-[1.02] tracking-[-0.035em] text-teal-950 sm:text-5xl lg:text-[3.25rem] xl:text-[4rem]"
                >
                  Educate an Orphan Uganda
                </h1>

                <div className="my-7 h-px w-full bg-teal-900/10"></div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <div className="mb-2 flex items-center gap-2 text-teal-800">
                      <i className="ri-target-line text-lg" aria-hidden="true"></i>
                      <h2 className="font-bold">Our Mission</h2>
                    </div>
                    <p className="text-sm leading-6 text-gray-700 sm:text-[15px]">
                      To provide comprehensive educational support to orphaned
                      and vulnerable children in Uganda, ensuring access to
                      quality education and essential resources.
                    </p>
                  </div>
                  <div>
                    <div className="mb-2 flex items-center gap-2 text-teal-800">
                      <i className="ri-eye-line text-lg" aria-hidden="true"></i>
                      <h2 className="font-bold">Our Vision</h2>
                    </div>
                    <p className="text-sm leading-6 text-gray-700 sm:text-[15px]">
                      A Uganda where every child has equal access to quality
                      education and the opportunity to reach their full
                      potential.
                    </p>
                  </div>
                </div>

                <Link
                  to="/get-involved"
                  className="mt-7 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-teal-700 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-teal-900/10 transition-colors duration-300 hover:bg-teal-800 sm:w-auto"
                >
                  Join Our Journey
                  <i className="ri-arrow-right-line" aria-hidden="true"></i>
                </Link>
              </div>
            </div>

            <div className="relative order-1 min-h-[300px] sm:min-h-[420px] lg:order-2 lg:min-h-0">
              <OptimizedImage
                src="https://readdy.ai/api/search-image?query=heartwarming%20scene%20of%20African%20educators%20and%20volunteers%20with%20Ugandan%20children%20in%20school%20setting%2C%20genuine%20smiles%20and%20connection%2C%20natural%20outdoor%20lighting%2C%20authentic%20community%20interaction%2C%20diverse%20group%20showing%20teamwork%20and%20care%2C%20documentary%20photography%20style%20capturing%20real%20moment%20of%20educational%20support&width=800&height=1000&seq=about-hero-001&orientation=portrait"
                fallbackSrc="/images/home/hero-fallback.svg"
                alt="Educators and volunteers supporting Ugandan children"
                className="absolute inset-0 h-full w-full object-cover object-[center_35%]"
                loading="eager"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-teal-950/25 via-transparent to-transparent lg:bg-gradient-to-r lg:from-teal-950/15 lg:via-transparent lg:to-transparent"></div>
              <div className="absolute bottom-4 left-4 rounded-xl border border-white/30 bg-teal-950/75 px-4 py-3 text-white backdrop-blur-md sm:bottom-6 sm:left-6">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-300 sm:text-xs">
                  Community led
                </p>
                <p className="mt-1 text-sm font-semibold sm:text-base">
                  Education. Dignity. Opportunity.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Story Timeline */}
        <section
          id="journey"
          className="scroll-mt-20 py-12 md:py-24 px-4 md:px-6 bg-gray-50"
          aria-labelledby="journey-heading"
        >
          <div className="max-w-5xl mx-auto">
            <div className="text-center mb-12 md:mb-20">
              <h2
                id="journey-heading"
                className="text-3xl md:text-5xl font-bold text-gray-900 mb-4 md:mb-6"
              >
                Our Journey
              </h2>
              <p className="text-base md:text-xl text-gray-600 max-w-3xl mx-auto px-4">
                From a small group of passionate educators to an organization
                transforming thousands of lives across Uganda
              </p>
            </div>

            {/* Desktop Timeline - Hidden on Mobile */}
            <div className="relative hidden md:block">
              {/* Timeline Spine */}
              <div className="absolute left-1/2 transform -translate-x-1/2 w-1 h-full bg-teal-200"></div>

              {/* Timeline Items */}
              <div className="space-y-24">
                {displayTimeline.map((item, index) => (
                  <div
                    key={index}
                    className={`relative flex items-center ${index % 2 === 0 ? 'flex-row' : 'flex-row-reverse'}`}
                  >
                    {/* Content */}
                    <div
                      className={`w-1/2 ${index % 2 === 0 ? 'pr-16 text-right' : 'pl-16 text-left'}`}
                    >
                      <div className="inline-block px-6 py-2 bg-amber-500 text-white font-bold rounded-full mb-4">
                        {item.year}
                      </div>
                      <h3 className="text-3xl font-bold text-gray-900 mb-4">
                        {item.title}
                      </h3>
                      <p className="text-lg text-gray-700 leading-relaxed">
                        {item.description}
                      </p>
                    </div>

                    {/* Center Node */}
                    <div className="absolute left-1/2 transform -translate-x-1/2 w-6 h-6 bg-teal-600 rounded-full border-4 border-white shadow-lg z-10"></div>

                    {/* Image */}
                    <div
                      className={`w-1/2 ${index % 2 === 0 ? 'pl-16' : 'pr-16'}`}
                    >
                      <div className="rounded-2xl overflow-hidden shadow-xl">
                        <OptimizedImage
                          src={
                            item.image || '/images/home/hero-fallback.svg'
                          }
                          fallbackSrc="/images/home/hero-fallback.svg"
                          alt={item.title}
                          className="w-full h-64 object-cover object-top"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Mobile Timeline - Vertical Layout */}
            <div className="md:hidden relative">
              {/* Mobile Timeline Spine */}
              <div className="absolute left-6 top-0 w-0.5 h-full bg-teal-200"></div>

              {/* Mobile Timeline Items */}
              <div className="space-y-8">
                {displayTimeline.map((item, index) => (
                  <div key={index} className="relative pl-16">
                    {/* Timeline Node */}
                    <div className="absolute left-3.5 top-2 w-5 h-5 bg-teal-600 rounded-full border-4 border-white shadow-lg z-10"></div>

                    {/* Year Badge */}
                    <div className="inline-block px-4 py-1.5 bg-amber-500 text-white text-sm font-bold rounded-full mb-3">
                      {item.year}
                    </div>

                    {/* Content Card */}
                    <div className="bg-white rounded-xl shadow-md overflow-hidden">
                      {/* Image */}
                      <div className="w-full h-48">
                        <OptimizedImage
                          src={
                            item.image || '/images/home/hero-fallback.svg'
                          }
                          fallbackSrc="/images/home/hero-fallback.svg"
                          alt={item.title}
                          className="w-full h-full object-cover object-top"
                        />
                      </div>

                      {/* Text Content */}
                      <div className="p-5">
                        <h3 className="text-xl font-bold text-gray-900 mb-3">
                          {item.title}
                        </h3>
                        <p className="text-sm text-gray-700 leading-relaxed">
                          {item.description}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Board Members Section */}
        <section
          id="board"
          className="scroll-mt-20 py-24 px-6 bg-white"
          aria-labelledby="leadership-heading"
        >
          <div className="max-w-7xl mx-auto">
            <div className="text-center mb-16">
              <h2
                id="leadership-heading"
                className="text-5xl font-bold text-gray-900 mb-6"
              >
                Leadership & Governance
              </h2>
              <div className="w-20 h-1 bg-teal-600 mx-auto"></div>
            </div>

            <div className="grid md:grid-cols-3 gap-8">
              {displayBoardMembers.map((member, index) => (
                <article
                  key={index}
                  tabIndex={0}
                  role="button"
                  aria-pressed={activeBoardMember === index}
                  onClick={() =>
                    setActiveBoardMember(current =>
                      current === index ? null : index
                    )
                  }
                  onKeyDown={event => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      setActiveBoardMember(current =>
                        current === index ? null : index
                      );
                    }
                    if (event.key === 'Escape') {
                      setActiveBoardMember(null);
                    }
                  }}
                  className="group relative rounded-2xl overflow-hidden shadow-lg hover:shadow-2xl focus:shadow-2xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:ring-offset-4 transition-all duration-300 cursor-pointer"
                  aria-label={`${member.name}, ${member.role}`}
                >
                  <div className="aspect-square">
                    <OptimizedImage
                      src={
                        member.image || '/images/home/hero-fallback.svg'
                      }
                      fallbackSrc="/images/home/hero-fallback.svg"
                      alt={member.name}
                      className="w-full h-full object-cover object-top"
                    />
                  </div>

                  {/* Hover Overlay */}
                  <div
                    className={`absolute inset-0 flex items-center justify-center p-8 transition-all duration-300 ${
                      activeBoardMember === index
                        ? 'bg-teal-900/90'
                        : 'bg-teal-900/0 group-hover:bg-teal-900/90 group-focus:bg-teal-900/90'
                    }`}
                  >
                    <div
                      className={`text-white text-center transition-opacity duration-300 ${
                        activeBoardMember === index
                          ? 'opacity-100'
                          : 'opacity-0 group-hover:opacity-100 group-focus:opacity-100'
                      }`}
                    >
                      <h3 className="text-2xl font-bold mb-2">{member.name}</h3>
                      <p className="text-teal-200 mb-4 text-lg">
                        {member.role}
                      </p>
                      <p className="text-sm leading-relaxed text-white/90">
                        {member.bio}
                      </p>
                    </div>
                  </div>

                  {/* Default Info */}
                  <div
                    className={`absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-6 transition-opacity duration-300 ${
                      activeBoardMember === index
                        ? 'opacity-0'
                        : 'opacity-100 group-hover:opacity-0 group-focus:opacity-0'
                    }`}
                  >
                    <h3 className="text-xl font-bold text-white mb-1">
                      {member.name}
                    </h3>
                    <p className="text-teal-200">{member.role}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Values Section */}
        <section
          id="values"
          className="scroll-mt-20 py-24 px-6 bg-amber-50"
          aria-labelledby="values-heading"
        >
          <div className="max-w-7xl mx-auto">
            <div className="text-center mb-16">
              <h2
                id="values-heading"
                className="text-5xl font-bold text-gray-900 mb-6"
              >
                Our Core Values
              </h2>
              <p className="text-xl text-gray-600 max-w-3xl mx-auto">
                These principles guide every decision we make and every action
                we take
              </p>
            </div>

            <div className="grid md:grid-cols-4 gap-8">
              {values.map((value, index) => (
                <div
                  key={index}
                  className="text-center p-8 bg-white rounded-2xl shadow-md hover:shadow-xl transition-all duration-300 hover:-translate-y-2 cursor-pointer"
                >
                  <div className="w-16 h-16 bg-teal-600 rounded-full flex items-center justify-center mx-auto mb-6">
                    <i className={`${value.icon} text-3xl text-white`}></i>
                  </div>
                  <h3 className="text-2xl font-bold text-gray-900 mb-4">
                    {value.title}
                  </h3>
                  <p className="text-gray-600 leading-relaxed">
                    {value.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* CTA Section */}
        <section className="py-24 px-6 bg-teal-700">
          <div className="max-w-4xl mx-auto text-center">
            <h2 className="text-5xl font-bold text-white mb-6">
              Join Our Mission
            </h2>
            <p className="text-xl text-teal-100 mb-12 leading-relaxed">
              Together, we can create lasting change in the lives of Uganda's
              most vulnerable children
            </p>
            <div className="flex flex-col sm:flex-row gap-6 justify-center">
              <Link
                to="/donate"
                className="px-10 py-5 bg-amber-500 text-white text-lg font-semibold rounded-full hover:bg-amber-600 transition-all duration-300 shadow-lg hover:scale-105 whitespace-nowrap cursor-pointer"
              >
                Support Our Work
              </Link>
              <Link
                to="/get-involved"
                className="px-10 py-5 bg-white text-teal-700 text-lg font-semibold rounded-full hover:bg-teal-50 transition-all duration-300 whitespace-nowrap cursor-pointer"
              >
                Get Involved
              </Link>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
