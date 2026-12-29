import 'dotenv/config';
import { PrismaClient, Domain } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * Initial interview track catalog for Indian campus placements.
 * Run with: npm --prefix server run prisma:seed
 */
const TRACKS = [
  {
    title: 'Software Engineer – Full Stack',
    domain: Domain.TECH,
    difficulty: 'Intermediate',
    systemContextJson: {
      summary:
        'Campus SDE interview covering DSA fundamentals, REST APIs, database modeling, React state management, and production debugging.',
      targetCompanies: ['Atlassian', 'Flipkart', 'Razorpay', 'Meesho', 'PhonePe'],
      durationMinutes: 45,
      focusAreas: [
        'Data Structures & Algorithms',
        'REST & Database Design',
        'React & Web Performance',
        'System Trade-offs',
      ],
      panelMembers: [
        {
          id: 'tech_lead',
          name: 'Arjun Nair',
          role: 'Staff Software Engineer',
          focus: 'DSA, API design, and scalability trade-offs',
          temperament: 'Analytical and direct; asks concise follow-up questions.',
        },
        {
          id: 'domain_expert',
          name: 'Sneha Kulkarni',
          role: 'Senior Frontend Architect',
          focus: 'React rendering, browser internals, and debugging',
          temperament: 'Practical and collaborative; probes edge cases.',
        },
        {
          id: 'hr_manager',
          name: 'Meera Menon',
          role: 'Campus Hiring Manager',
          focus: 'Ownership, teamwork, project impact, and cultural fit',
          temperament: 'Warm yet incisive; looks for STAR-structured answers.',
        },
      ],
    },
  },
  {
    title: 'Backend & Distributed Systems',
    domain: Domain.TECH,
    difficulty: 'Advanced',
    systemContextJson: {
      summary:
        'High-bar backend placement panel focused on concurrency, PostgreSQL indexing, caching, rate limiting, and microservice reliability.',
      targetCompanies: ['Uber', 'Amazon', 'Swiggy', 'CRED', 'Microsoft'],
      durationMinutes: 45,
      focusAreas: [
        'SQL Indexing & Transactions',
        'Caching & Rate Limiting',
        'Async Queues & Retries',
        'OS & Networking Basics',
      ],
      panelMembers: [
        {
          id: 'tech_lead',
          name: 'Vikram Deshmukh',
          role: 'Principal Backend Engineer',
          focus: 'Distributed consistency, queues, and fault tolerance',
          temperament: 'Rigorous; challenges every single-point-of-failure assumption.',
        },
        {
          id: 'domain_expert',
          name: 'Rohan Banerjee',
          role: 'Database Systems Lead',
          focus: 'Query plans, ACID isolation levels, and schema normalization',
          temperament: 'Detail-oriented; loves concrete examples.',
        },
        {
          id: 'hr_manager',
          name: 'Ananya Rao',
          role: 'Engineering Manager',
          focus: 'Prioritization, conflict resolution, and internship learnings',
          temperament: 'Structured and empathetic; values clarity over buzzwords.',
        },
      ],
    },
  },
  {
    title: 'Data Science & ML Engineer',
    domain: Domain.TECH,
    difficulty: 'Intermediate',
    systemContextJson: {
      summary:
        'Campus Data/ML panel testing probability, SQL analytics, classical ML evaluation, feature engineering, and modern LLM application design.',
      targetCompanies: ['Google', 'Fractal', 'Tiger Analytics', 'Zomato', 'Walmart Labs'],
      durationMinutes: 45,
      focusAreas: [
        'Probability & Statistics',
        'Model Evaluation & Bias-Variance',
        'SQL & Data Pipelines',
        'RAG & Applied ML Systems',
      ],
      panelMembers: [
        {
          id: 'tech_lead',
          name: 'Dr. Kavita Iyer',
          role: 'Lead Applied Scientist',
          focus: 'Model selection, leakage prevention, and statistical rigor',
          temperament: 'Calm and Socratic; expects mathematical intuition.',
        },
        {
          id: 'domain_expert',
          name: 'Siddharth Verma',
          role: 'Senior ML Engineer',
          focus: 'Latency, monitoring, drift detection, and deployment',
          temperament: 'Hands-on; bridges theory to production realities.',
        },
        {
          id: 'hr_manager',
          name: 'Priya Sharma',
          role: 'Analytics Talent Partner',
          focus: 'Business storytelling, ambiguity handling, and ethics',
          temperament: 'Encouraging; checks how clearly you explain metrics to non-engineers.',
        },
      ],
    },
  },
  {
    title: 'Core Mechanical – Tata Steel Style',
    domain: Domain.CORE,
    difficulty: 'Intermediate',
    systemContextJson: {
      summary:
        'Authentic PSU & core manufacturing interview covering thermodynamics, strength of materials, fluid mechanics, metallurgy, and plant safety.',
      targetCompanies: ['Tata Steel', 'L&T', 'Bajaj Auto', 'Mahindra', 'Thermax'],
      durationMinutes: 40,
      focusAreas: [
        'Thermodynamics & Heat Transfer',
        'Strength of Materials & Design',
        'Manufacturing & Tolerances',
        'Plant Maintenance & Safety',
      ],
      panelMembers: [
        {
          id: 'tech_lead',
          name: 'Rajesh Chatterjee',
          role: 'Deputy General Manager – Operations',
          focus: 'First-principles thermodynamics, pumps, heat exchangers, and SOPs',
          temperament: 'Composed and grounded in shop-floor reality.',
        },
        {
          id: 'domain_expert',
          name: 'Suresh Patil',
          role: 'Chief Maintenance Engineer',
          focus: 'Stress-strain curves, failure modes, shafts, bearings, and NDT',
          temperament: 'Methodical; asks candidates to sketch free-body diagrams.',
        },
        {
          id: 'hr_manager',
          name: 'Nandini Bose',
          role: 'Senior HR Business Partner',
          focus: 'Shift flexibility, plant relocation, teamwork, and safety mindset',
          temperament: 'Warm and pragmatic; values sincerity and resilience.',
        },
      ],
    },
  },
  {
    title: 'Core Electrical & Power Systems',
    domain: Domain.CORE,
    difficulty: 'Intermediate',
    systemContextJson: {
      summary:
        'Core electrical placement interview focusing on machines, transformers, switchgear protection, power electronics, and control systems.',
      targetCompanies: ['Siemens', 'ABB', 'NTPC', 'Power Grid', 'Schneider Electric'],
      durationMinutes: 40,
      focusAreas: [
        'Induction Motors & Transformers',
        'Power System Protection',
        'Power Electronics Converters',
        'Control Loops & PLC Basics',
      ],
      panelMembers: [
        {
          id: 'tech_lead',
          name: 'Harishankar Menon',
          role: 'Lead Electrical Engineer',
          focus: 'Transformer efficiency, fault currents, and synchronous machines',
          temperament: 'Crisp and conceptual; tests unit awareness and phasor intuition.',
        },
        {
          id: 'domain_expert',
          name: 'Deepak Joshi',
          role: 'Automation & Drives Specialist',
          focus: 'VFDs, PID tuning, switchgear, and industrial grounding',
          temperament: 'Curious and scenario-driven.',
        },
        {
          id: 'hr_manager',
          name: 'Sunita Agrawal',
          role: 'Campus Recruitment Lead',
          focus: 'Field commissioning readiness, safety culture, and leadership',
          temperament: 'Supportive and attentive to real project contributions.',
        },
      ],
    },
  },
  {
    title: 'Metallurgy & Production Engineering',
    domain: Domain.CORE,
    difficulty: 'Intermediate',
    systemContextJson: {
      summary:
        'Specialized core panel covering Fe-C phase diagrams, heat treatment, casting/rolling defects, Lean/Six Sigma, and production planning.',
      targetCompanies: ['JSW Steel', 'Hindalco', 'SAIL', 'Vedanta', 'Tata Motors'],
      durationMinutes: 40,
      focusAreas: [
        'Fe-C Phase Diagram & Heat Treatment',
        'Casting, Forging & Rolling Defects',
        'Quality Control & SPC',
        'Lean Manufacturing & OEE',
      ],
      panelMembers: [
        {
          id: 'tech_lead',
          name: 'Dr. Alok Sengupta',
          role: 'Head of Process Metallurgy',
          focus: 'Microstructure, quenching, tempering, and blast furnace basics',
          temperament: 'Scholarly yet practical; appreciates exact phase names.',
        },
        {
          id: 'domain_expert',
          name: 'Manish Tiwari',
          role: 'Production Planning Manager',
          focus: 'Six Sigma DMAIC, bottleneck analysis, and line balancing',
          temperament: 'Data-driven; asks about cycle-time improvements.',
        },
        {
          id: 'hr_manager',
          name: 'Ritu Kapoor',
          role: 'Talent Acquisition Manager',
          focus: 'Cross-functional communication, discipline, and core career motivation',
          temperament: 'Balanced and direct.',
        },
      ],
    },
  },
  {
    title: 'HR & Behavioral',
    domain: Domain.HR,
    difficulty: 'Foundational',
    systemContextJson: {
      summary:
        'Cross-branch placement HR round sharpening STAR storytelling, resume defense, conflict management, salary expectations, and career clarity.',
      targetCompanies: ['All Tech, Consulting & Core Recruiters'],
      durationMinutes: 30,
      focusAreas: [
        'STAR Method Storytelling',
        'Resume & Final-Year Project Defense',
        'Conflict & Failure Reflection',
        'Company Fit & Communication',
      ],
      panelMembers: [
        {
          id: 'hr_manager',
          name: 'Shruti Malhotra',
          role: 'Director – University Relations',
          focus: 'Motivation, adaptability, ethics, and long-term career alignment',
          temperament: 'Poised and perceptive; probes vague generalizations.',
        },
        {
          id: 'domain_expert',
          name: 'Karan Mehta',
          role: 'Hiring Panelist',
          focus: 'Practical decision-making and cross-team collaboration',
          temperament: 'Conversational; listens for genuine ownership.',
        },
        {
          id: 'tech_lead',
          name: 'Neha Choudhary',
          role: 'Project Mentor',
          focus: 'Clarity when explaining technical or academic work concisely',
          temperament: 'Friendly and structured; tracks pacing and filler words.',
        },
      ],
    },
  },
];

async function main() {
  console.log(`Seeding ${TRACKS.length} interview tracks into PostgreSQL...`);

  for (const track of TRACKS) {
    await prisma.track.upsert({
      where: { title: track.title },
      update: {
        domain: track.domain,
        difficulty: track.difficulty,
        systemContextJson: track.systemContextJson,
      },
      create: track,
    });
  }

  const count = await prisma.track.count();
  console.log(`Done. Total tracks in database: ${count}`);
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
