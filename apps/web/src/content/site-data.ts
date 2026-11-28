import {
  Code2, Smartphone, ShoppingBag, Zap, Target, Clock, Users, Shield, Cloud,
  Layout, Database, Server, Globe, PenTool, Search, Bot, GitBranch, Landmark,
  HeartPulse, Briefcase, Store, Building2, Rocket, GraduationCap, Truck,
  Activity, Linkedin, Twitter, Github, ShoppingCart, Tv, Scale } from 'lucide-react';
import {
  NavColumn, NavFeature, CaseStudy, Testimonial, FAQ, Stat, Tech,
  EngagementModel, ProcessStep, Industry, Hero, SocialLink, Certification,
} from './types';

export const navData: Record<string, { columns: NavColumn[]; featured?: NavFeature }> = {
  services: {
    columns: [
      { title: 'Development', links: [
        { name: 'Web Development', href: '/services/web-development', desc: 'Next.js & React sites' },
        { name: 'Software Dev', href: '/services/software-development', desc: 'SaaS & internal tools' },
        { name: 'App Development', href: '/services/app-development', desc: 'iOS & Android apps' },
        { name: 'E-Commerce', href: '/services/ecommerce', desc: 'Stores & booking engines' },
      ]},
      { title: 'Design & Growth', links: [
        { name: 'UI/UX Design', href: '/services/ui-ux', desc: 'Figma design systems' },
        { name: 'AI & Automation', href: '/services/ai-automation', desc: 'LLM integrations' },
        { name: 'SEO', href: '/services/seo', desc: 'Rank higher, load faster' },
        { name: 'Cloud & DevOps', href: '/services/devops', desc: 'AWS, GCP, CI/CD' },
      ]},
    ],
    featured: { title: 'Hotel Direct Booking', desc: 'How we cut OTA commissions by 90%.', href: '/work/hotel-direct-booking', tag: 'Case Study' },
  },
  industries: {
    columns: [
      { title: 'Sectors', links: [
        { name: 'Fintech', href: '/industries/fintech', desc: 'Secure financial platforms' },
        { name: 'Hospitality', href: '/industries/hospitality', desc: 'Booking engines' },
        { name: 'Healthcare', href: '/industries/healthcare', desc: 'Patient portals' },
        { name: 'Retail', href: '/industries/retail', desc: 'E-commerce storefronts' },
        { name: 'View All Industries', href: '/industries', desc: 'See all sectors' },
      ]},
    ],
  },
  work: {
    columns: [
      { title: 'Portfolio', links: [
        { name: 'All Case Studies', href: '/work', desc: 'Proof of our work' },
        { name: 'Client Reviews', href: '/work/testimonials', desc: 'What they say' },
      ]},
    ],
    featured: { 
      title: 'Hotel Direct Booking', 
      desc: 'How we cut OTA commissions by 90%.', 
      href: '/work/hotel-direct-booking', 
      tag: 'Featured Case Study' 
    },
  },
  resources: {
    columns: [
      { title: 'Learn', links: [
        { name: 'Blog', href: '/blog', desc: 'Insights & tutorials' },
        { name: 'Guides', href: '/guides', desc: 'In-depth resources' },
        { name: 'FAQ', href: '/faq', desc: 'Common questions' },
      ]},
      { title: 'Tools', links: [
        { name: 'Estimator', href: '/tools/estimator', desc: 'Get a quick quote' },
        { name: 'Audit', href: '/tools/audit', desc: 'Check performance' },
      ]},
    ],
  },
  tools: {
    columns: [
      { title: 'Free Tools', links: [
        { name: 'Website Audit', href: '/tools/audit', desc: 'Get real Google Lighthouse scores' },
        { name: 'Project Estimator', href: '/tools/estimator', desc: 'Calculate your project budget' },
      ]},
    ],
  },
  locations: {
    columns: [
      { title: 'Global Reach', links: [
        { name: 'Delhi NCR', href: '/locations/delhi', desc: 'Serving the capital region' },
        { name: 'Mumbai', href: '/locations/mumbai', desc: 'Financial & media hub' },
        { name: 'Bengaluru', href: '/locations/bengaluru', desc: 'Silicon Valley of India' },
        { name: 'Varanasi', href: '/locations/varanasi', desc: 'Our headquarters' },
        { name: 'Dubai', href: '/locations/dubai', desc: 'Middle East operations' },
        { name: 'View All Locations', href: '/locations', desc: 'See all regions' },
      ]},
    ],
  },
  company: {
    columns: [
      { title: 'Company', links: [
        { name: 'About Us', href: '/about', desc: 'How we started' },
        { name: 'Our Team', href: '/team', desc: 'Meet the builders' },
        { name: 'Careers', href: '/careers', desc: 'Join us' },
        { name: 'Contact', href: '/contact', desc: 'Get in touch' },
      ]},
      { title: 'Engagement', links: [
        { name: 'Pricing', href: '/pricing', desc: 'Transparent pricing' },
        { name: 'Our Process', href: '/process', desc: 'How we work' },
      ]},
    ],
    featured: {
      title: 'Our Process',
      desc: 'How we deliver projects on time.',
      href: '/process',
      tag: 'How We Work'
    }
  },
};

export const industriesData: Industry[] = [
  { slug: 'fintech', title: 'Fintech', icon: Landmark, description: 'Secure financial platforms.', challenges: ['Strict compliance', 'High security', 'Transaction load'], solutions: ['PCI-DSS architecture', 'MFA', 'Real-time dashboards'] },
  { slug: 'hospitality', title: 'Hospitality', icon: Store, description: 'Direct booking engines.', challenges: ['OTA fees', 'Seasonal traffic'], solutions: ['Commission-free engines', 'Auto-scaling'] },
  { slug: 'healthcare', title: 'Healthcare', icon: HeartPulse, description: 'Patient portals.', challenges: ['Privacy', 'Legacy systems'], solutions: ['End-to-end encryption', 'HL7 APIs'] },
  { slug: 'retail', title: 'Retail', icon: Briefcase, description: 'E-commerce storefronts.', challenges: ['Cart abandonment'], solutions: ['Headless commerce'] },
  { slug: 'startups', title: 'Startups', icon: Rocket, description: 'MVPs & SaaS.', challenges: ['Budget', 'Speed'], solutions: ['Rapid sprints', 'Cloud-native'] },
  { slug: 'education', title: 'Education', icon: GraduationCap, description: 'EdTech platforms.', challenges: ['Engagement'], solutions: ['Gamification'] },
  { slug: 'real-estate', title: 'Real Estate', icon: Building2, description: 'Property portals.', challenges: ['Search UX'], solutions: ['Map integrations'] },
  { slug: 'logistics', title: 'Logistics', icon: Truck, description: 'Fleet management.', challenges: ['Real-time tracking'], solutions: ['IoT dashboards'] },
  { slug: 'manufacturing', title: 'Manufacturing', icon: Activity, description: 'Supply chain tools.', challenges: ['Legacy ERP'], solutions: ['Custom APIs'] },
  { slug: 'government', title: 'Government', icon: Shield, description: 'Public sector portals.', challenges: ['Accessibility'], solutions: ['WCAG 2.1 AA'] },
  { slug: 'smb', title: 'Small and Medium Businesses', icon: Store, description: 'Software that grows with your team.', challenges: ['Limited in-house engineering', 'Spreadsheets that break as you grow'], solutions: ['Fixed-scope builds', 'Simple CMS and CRM'] },
  { slug: 'enterprise', title: 'Large Enterprises', icon: Building2, description: 'Platforms built for scale and governance.', challenges: ['Many overlapping systems', 'Strict audit and access rules'], solutions: ['Integration architecture', 'Role-based access and audit logs'] },
  { slug: 'ecommerce', title: 'E-commerce', icon: ShoppingCart, description: 'Storefronts that convert and scale.', challenges: ['Checkout drop-off', 'Stock and order complexity'], solutions: ['Fast, accessible checkout', 'Inventory and order automation'] },
  { slug: 'media-entertainment', title: 'Media and Entertainment', icon: Tv, description: 'Publishing and streaming platforms.', challenges: ['Heavy media loads', 'Audience engagement'], solutions: ['Optimised media delivery', 'Personalised content feeds'] },
  { slug: 'professional-services', title: 'Professional Services', icon: Scale, description: 'Client portals and practice software.', challenges: ['Client document exchange', 'Billable time tracking'], solutions: ['Secure client portal', 'Time and billing tools'] },
];

export const heroData: Hero = {
  badge: 'Accepting new projects for Q4',
  title: 'We build software that',
  titleHighlight: 'scales.',
  description: 'From MVP to enterprise — sub-2s load times, security-first architecture, and built to convert your visitors into customers.',
  primaryCta: { text: 'Book a Call', href: '/contact' },
  secondaryCta: { text: 'See Our Work', href: '/work' },
  trustPoints: [
    { text: 'SLA available on request', icon: Shield },
    { text: 'Sub-2s load standard', icon: Clock },
  ],
};

export const statsData: Stat[] = [
  { value: '100%', label: 'Code Ownership' },
  { value: '< 2s', label: 'Target Load Time' },
  { value: '99.9%', label: 'SLA Target' },
  { value: '0', label: 'Hidden Fees' },
];

export const engagementModels: EngagementModel[] = [
  { title: 'Fixed Price', desc: 'Best for clearly defined projects with a fixed scope.', icon: Target },
  { title: 'Time & Materials', desc: 'Best for evolving projects. Pay for hours spent.', icon: Clock },
  { title: 'Dedicated Team', desc: 'Best for long-term partnerships. Get a dedicated squad.', icon: Users },
];

export const processSteps: ProcessStep[] = [
  { n: '01', title: 'Discover', desc: 'We learn your business, users, and constraints.' },
  { n: '02', title: 'Design', desc: 'Wireframes, then high-fidelity Figma designs.' },
  { n: '03', title: 'Build', desc: 'We build in weekly sprints with live progress.' },
  { n: '04', title: 'QA', desc: 'Cross-browser, accessibility, and security tests.' },
  { n: '05', title: 'Launch', desc: 'We deploy and monitor the first 72 hours.' },
  { n: '06', title: 'Support', desc: '30–90 days of support included.' },
];

export const caseStudies: CaseStudy[] = [
  {
    slug: 'hotel-direct-booking',
    client: 'Coastal Hotels',
    sector: 'Hospitality',
    service: 'E-Commerce & Booking',
    title: 'Cutting OTA commissions by 90%',
    problem: 'Coastal Hotels was paying 22% commission to Booking.com and Agoda. They had no direct booking channel.',
    solution: 'We built a custom booking engine with real-time availability, integrated Razorpay, and connected it to their PMS.',
    results: [
      { metric: '90%', label: 'lower fees' },
      { metric: '3.2x', label: 'direct bookings' },
      { metric: '0.9s', label: 'load time' },
    ],
    techStack: ['Next.js', 'Razorpay', 'PostgreSQL', 'Cloudflare'],
    timeline: '8 weeks',
    quote: { text: 'We recovered the entire build cost in under 3 months.', author: 'Priya M.', role: 'Owner' },
  },
  {
    slug: 'fintech-dashboard',
    client: 'Ledgerly',
    sector: 'Fintech',
    service: 'Software Development',
    title: 'Dashboard 12x faster',
    problem: "Ledgerly's internal finance dashboard took 11 seconds to load and crashed weekly.",
    solution: 'We rebuilt it on Next.js + Postgres, with streaming server components and aggressive caching.',
    results: [
      { metric: '12x', label: 'faster' },
      { metric: '0', label: 'downtime' },
      { metric: '94%', label: 'daily usage' },
    ],
    techStack: ['Next.js', 'PostgreSQL', 'Drizzle'],
    timeline: '10 weeks',
  },
];

export const testimonials: Testimonial[] = [
  { quote: 'Nova Horizon rebuilt our entire booking engine in 8 weeks. Our direct bookings went up 3.2x. Best investment we made all year.', author: 'Priya M.', role: 'Owner, Coastal Hotels', rating: 5, hasVideo: false },
  { quote: "The team is incredibly fast. They didn't just write code; they understood our business model and built exactly what we needed.", author: 'Rahul S.', role: 'Founder, Ledgerly', rating: 5 },
  { quote: 'Sub-2 second load times on mobile. Our conversion rate doubled. Their attention to performance is unmatched.', author: 'Anita K.', role: 'CMO, Bloom & Co', rating: 5 },
];

export const techStack: Tech[] = [
  { name: 'React', category: 'Frontend', icon: Code2 },
  { name: 'Next.js', category: 'Frontend', icon: Layout },
  { name: 'TypeScript', category: 'Frontend', icon: Code2 },
  { name: 'Tailwind', category: 'Frontend', icon: PenTool },
  { name: 'Node.js', category: 'Backend', icon: Server },
  { name: 'Python', category: 'Backend', icon: Code2 },
  { name: 'Go', category: 'Backend', icon: Globe },
  { name: 'PostgreSQL', category: 'Database', icon: Database },
  { name: 'MongoDB', category: 'Database', icon: Database },
  { name: 'Cloudflare', category: 'Cloud', icon: Cloud },
  { name: 'AWS', category: 'Cloud', icon: Cloud },
  { name: 'Docker', category: 'DevOps', icon: GitBranch },
];

export const faqs: FAQ[] = [
  // PRICING
  { category: 'Pricing', q: 'How much does a basic website cost?', a: 'Our basic marketing websites start at ₹15,000. This includes a custom design, mobile responsiveness, and a contact form. For custom web apps or AI integrations, we provide a custom quote after a discovery call.' },
  { category: 'Pricing', q: 'Do you require a deposit?', a: 'Yes, we require a 50% upfront deposit to begin work. The remaining 50% is due upon project completion and your approval.' },
  { category: 'Pricing', q: 'Are there any hidden fees?', a: 'No. We give you a fixed quote before we start. The only recurring costs you will have are third-party services like domain names, hosting (e.g., Cloudflare), or premium APIs.' },
  { category: 'Pricing', q: 'Do you offer payment plans?', a: 'For larger projects, we can split payments into milestones (e.g., 30% upfront, 30% at design approval, 40% at launch). We can discuss this during our call.' },
  { category: 'Pricing', q: 'Why is custom software more expensive than WordPress?', a: 'WordPress is a template system. Custom software (like Next.js or React) requires writing code from scratch, designing unique database architectures, and building bespoke features. You pay for performance, security, and scalability.' },

  // TIMELINE
  { category: 'Timeline', q: 'How long does a project take?', a: 'A standard 5-10 page marketing website takes 2-4 weeks. Custom software or AI integrations take 6-12 weeks depending on the complexity.' },
  { category: 'Timeline', q: 'Do you work on weekends?', a: 'Our core team works Monday through Friday. However, for urgent maintenance clients, we offer weekend SLA support.' },
  { category: 'Timeline', q: 'What is the fastest you can build a website?', a: 'If you have all your content (text, images) ready, we can launch a basic site in 7-10 days. Rush fees may apply.' },
  { category: 'Timeline', q: 'What causes delays in projects?', a: 'The biggest cause of delay is waiting for client feedback or content (text and images). If you can provide assets quickly, we will ship fast.' },
  { category: 'Timeline', q: 'Can we launch in phases?', a: 'Yes. We often build an MVP (Minimum Viable Product) first, launch it, and then add advanced features in Phase 2 based on real user feedback.' },

  // PROCESS
  { category: 'Process', q: 'How do we communicate during the project?', a: 'We use Slack or WhatsApp for daily communication. We also hold weekly video calls to review progress and get your feedback.' },
  { category: 'Process', q: 'Do I need to have a design ready?', a: 'No. Our team handles the UI/UX design. We will create wireframes and visual mockups for you to approve before we write any code.' },
  { category: 'Process', q: 'Do I write the content myself?', a: 'You can, but we recommend letting us help. We can provide SEO-optimized copywriting for an additional fee to ensure your site actually converts.' },
  { category: 'Process', q: 'What happens if I want to change the design halfway through?', a: 'We allow minor revisions. However, major changes after design approval will require a change order and may add to the timeline and cost.' },
  { category: 'Process', q: 'Do you work with clients outside India?', a: 'Yes, we work with clients globally, including the US, UK, and Middle East. We operate comfortably across time zones.' },

  // TECHNOLOGY
  { category: 'Technology', q: 'What tech stack do you use?', a: 'For the frontend, we primarily use Next.js, React, and Tailwind CSS. For the backend, we use Node.js or Python, depending on the project.' },
  { category: 'Technology', q: 'Where do you host your websites?', a: 'We deploy primarily on Cloudflare Pages or Vercel. This ensures blazing-fast load times, enterprise-grade security, and automatic SSL certificates.' },
  { category: 'Technology', q: 'Can you migrate my old WordPress site?', a: 'Yes. We can migrate your content to a modern headless CMS, ensuring no SEO rankings are lost by setting up 301 redirects.' },
  { category: 'Technology', q: 'Will my site be SEO optimized?', a: 'Yes. Every site we build gets technical SEO (meta tags, sitemaps, semantic HTML, fast load times) out of the box.' },
  { category: 'Technology', q: 'Do you build mobile apps?', a: 'Yes, we build cross-platform mobile apps using React Native, meaning we write one codebase that works on both iOS and Android.' },

  // AI & AUTOMATION
  { category: 'AI & Automation', q: 'What kind of AI integrations do you build?', a: 'We build custom LLM chatbots, document processing tools, automated workflows (n8n/Zapier), and AI-driven data analysis dashboards.' },
  { category: 'AI & Automation', q: 'Can you connect ChatGPT to my website?', a: 'Yes. We can train an AI assistant on your specific business data, so it can answer customer support queries on your site 24/7.' },
  { category: 'AI & Automation', q: 'Is AI safe for my business data?', a: 'We implement strict data privacy protocols. If we build AI tools for you, we ensure your proprietary data is never used to train public AI models.' },
  { category: 'AI & Automation', q: 'What is AGI and how does it relate to my business?', a: 'AGI (Artificial General Intelligence) is advanced AI capable of learning and reasoning. We use these models to build highly autonomous agents that can manage complex workflows, not just basic chatbots.' },
  { category: 'AI & Automation', q: 'How much does an AI chatbot cost?', a: 'A basic website chatbot starts at ₹25,000. Advanced AI agents that connect to your databases and process documents start at ₹1,00,000.' },

  // SUPPORT & LEGAL
  { category: 'Support', q: 'Do you offer support after launch?', a: 'Yes. Every project includes 30 to 90 days of free bug-fixing support after launch. After that, we offer monthly maintenance retainers.' },
  { category: 'Support', q: 'What does your maintenance retainer include?', a: 'Retainers cover software updates, security patches, database backups, uptime monitoring, and a set number of hours for minor content updates.' },
  { category: 'Legal', q: 'Who owns the code?', a: 'You do. Upon final payment, 100% of the intellectual property (IP), code, and design assets belong to you. We do not lock you into proprietary systems.' },
  { category: 'Legal', q: 'Do you sign NDAs?', a: 'Yes, we are happy to sign a Non-Disclosure Agreement before we even discuss your project idea.' },
  { category: 'Legal', q: 'Do you provide invoices and GST?', a: 'Yes, we operate as a registered agency and provide formal invoices with GST for all Indian clients.' },
];

export const footerData = {
  Services: [
    { name: 'Web Development', href: '/services/web-development' },
    { name: 'Software Dev', href: '/services/software-development' },
    { name: 'App Development', href: '/services/app-development' },
    { name: 'E-Commerce', href: '/services/ecommerce' },
    { name: 'UI/UX Design', href: '/services/ui-ux' },
  ],
  Industries: [
    { name: 'Fintech', href: '/industries/fintech' },
    { name: 'Hospitality', href: '/industries/hospitality' },
    { name: 'Healthcare', href: '/industries/healthcare' },
    { name: 'Retail', href: '/industries/retail' },
    { name: 'Startups', href: '/industries/startups' },
  ],
  Company: [
    { name: 'About Us', href: '/about' },
    { name: 'Our Team', href: '/team' },
    { name: 'Pricing', href: '/pricing' },
    { name: 'Careers', href: '/careers' },
    { name: 'Contact', href: '/contact' },
  ],
  Resources: [
    { name: 'Blog', href: '/blog' },
    { name: 'Case Studies', href: '/work' },
    { name: 'FAQ', href: '/faq' },
    { name: 'Free Tools', href: '/tools/estimator' },
    { name: 'Glossary', href: '/glossary' }, // <-- Glossary is here
  ],
  Locations: [
    { name: 'Delhi NCR', href: '/locations/delhi' },
    { name: 'Mumbai', href: '/locations/mumbai' },
    { name: 'Bengaluru', href: '/locations/bengaluru' },
    { name: 'Varanasi', href: '/locations/varanasi' },
    { name: 'Dubai', href: '/locations/dubai' },
  ],
  Legal: [
    { name: 'Privacy Policy', href: '/privacy-policy' },
    { name: 'Terms of Service', href: '/terms-of-service' },
    { name: 'Cookie Policy', href: '/cookie-policy' },
    { name: 'SLA Guarantee', href: '/sla-guarantee' }, // <-- Changed to /sla-guarantee
  ],
};

export const footerSocials: SocialLink[] = [
  { name: 'LinkedIn', href: 'https://linkedin.com/company/nova-horizon', icon: Linkedin },
  { name: 'X', href: 'https://x.com/novahorizon', icon: Twitter },
  { name: 'GitHub', href: 'https://github.com/novahorizon', icon: Github },
];

export const footerCertifications: Certification[] = [
  { name: 'Clutch', href: 'https://clutch.co/profile/nova-horizon' },
  { name: 'GoodFirms', href: 'https://goodfirms.co/company/nova-horizon' },
  { name: 'Google Partner', href: 'https://partners.google.com/' },
];

// ==========================================
// LOCATIONS DATA (For Level 7 SEO Pages)
// ==========================================
export interface LocationData {
  city: string;
  slug: string;
  region: string;
  localContext: string;
  industries: string[];
  stats: string;
  localHubs: string;
  localFaqs: { q: string; a: string }[];
}

export const locationsData: LocationData[] = [
  {
    city: 'Delhi NCR',
    slug: 'delhi',
    region: 'National Capital Region',
    localContext: 'From the fintech corridors of Gurugram to the legacy enterprises of South Delhi, we help NCR businesses modernize. Delhi is a hub for traditional businesses going digital. We build the scalable web apps and AI tools required to handle massive transaction volumes and strict compliance.',
    industries: ['Fintech', 'Real Estate', 'E-Commerce', 'Logistics'],
    stats: 'Home to 10,000+ active startups and the highest number of unicorns in India.',
    localHubs: 'Gurugram (Cyber City), Noida (Sector 62), South Delhi, and Connaught Place.',
    localFaqs: [
      { q: 'Do you offer in-person meetings in Delhi NCR?', a: 'Yes. While our engineering team is based in Varanasi, our founders frequently travel to Delhi NCR (Gurugram/Noida) for in-person discovery calls and project kickoffs.' },
      { q: 'How do you handle data compliance for NCR fintech startups?', a: 'We build with RBI compliance and PCI-DSS standards in mind, utilizing secure cloud architectures (AWS/Cloudflare) hosted in Indian regions.' }
    ]
  },
  {
    city: 'Mumbai',
    slug: 'mumbai',
    region: 'Maharashtra',
    localContext: 'Mumbai moves fast. Whether you are a D2C brand scaling in Andheri, a media giant in Lower Parel, or a financial institution in BKC, your digital presence needs to handle massive traffic spikes. We build high-performance e-commerce engines and scalable SaaS platforms that never crash during peak hours.',
    industries: ['Media & Entertainment', 'D2C Retail', 'Fintech', 'Real Estate'],
    stats: 'The financial capital of India and the highest-density hub for D2C brands.',
    localHubs: 'Bandra Kurla Complex (BKC), Andheri East, Lower Parel, and Navi Mumbai.',
    localFaqs: [
      { q: 'Can you handle high-traffic e-commerce spikes for Mumbai D2C brands?', a: 'Yes. We use headless architectures (Next.js + Shopify/Stripe) and edge caching (Cloudflare) to ensure your store stays online during flash sales and festive seasons.' },
      { q: 'Do you work with Mumbai media companies?', a: 'Yes, we build high-performance streaming platforms, content portals, and custom CMS solutions for media houses.' }
    ]
  },
  {
    city: 'Bengaluru',
    slug: 'bengaluru',
    region: 'Karnataka',
    localContext: 'In the Silicon Valley of India, software is the product. Bengaluru startups demand elite engineering, rapid MVP development, and deep AI integration. We partner with founders to build scalable SaaS platforms, AI agents, and complex internal tools that attract venture capital and scale globally.',
    industries: ['SaaS', 'AI/ML', 'EdTech', 'HealthTech'],
    stats: 'The highest density of tech talent and startup funding in India.',
    localHubs: 'Koramangala, Indiranagar, HSR Layout, and Whitefield.',
    localFaqs: [
      { q: 'Do you build MVPs for Bengaluru startups?', a: 'Yes. We specialize in 6-8 week MVP development cycles using Next.js and Supabase, allowing founders to launch and raise their next round quickly.' },
      { q: 'What AI frameworks do you use for Bengaluru SaaS companies?', a: 'We integrate OpenAI, LangChain, and custom vector databases to add intelligent automation to your existing SaaS platform.' }
    ]
  },
  {
    city: 'Varanasi',
    slug: 'varanasi',
    region: 'Uttar Pradesh',
    localContext: 'Headquartered in Varanasi, we are proud to bring world-class, Silicon Valley-grade engineering to our hometown. We support local hospitality businesses, educational institutions, and traditional manufacturing industries in modernizing their operations and reaching global audiences.',
    industries: ['Hospitality', 'Education', 'Healthcare', 'Manufacturing'],
    stats: 'Our home base and primary engineering hub, rapidly growing into a tech ecosystem.',
    localHubs: 'Lanka (BHU area), Sigra, and the developing IT parks.',
    localFaqs: [
      { q: 'Where is your office in Varanasi?', a: 'Our core engineering team is based in Varanasi. We work closely with local businesses in Sigra and Lanka for hospitality and educational software.' },
      { q: 'Do you offer internships for BHU students?', a: 'Yes, we frequently hire exceptional frontend and AI engineering interns from local universities like BHU and IIT-BHU.' }
    ]
  },
  {
    city: 'Dubai',
    slug: 'dubai',
    region: 'United Arab Emirates',
    localContext: 'Dubai is a global hub for luxury real estate, logistics, and hospitality. We help Dubai businesses build premium digital experiences that match the city\'s high standards. From high-end real estate portals to automated logistics dashboards, we deliver enterprise-grade software across the 1.5-hour time zone overlap.',
    industries: ['Real Estate', 'Logistics', 'Hospitality', 'Fintech'],
    stats: 'The Middle East\'s premier business hub, known for rapid digitization.',
    localHubs: 'Dubai Marina, Business Bay, Downtown Dubai, and DIFC (Dubai International Financial Centre).',
    localFaqs: [
      { q: 'How do you manage time zones with Dubai clients?', a: 'Dubai is only 1.5 hours behind India. Our core working hours overlap perfectly, allowing us to have live calls and daily updates with Dubai clients.' },
      { q: 'Do you build luxury real estate portals for Dubai?', a: 'Yes. We build high-end property listing platforms with 360-degree virtual tours, real-time agent chat, and seamless CRM integration.' }
    ]
  }
];
