import {
  Code2, Smartphone, ShoppingBag, Zap, Target, Clock, Users,
  Cloud, Layout, Database, Server, Globe, PenTool, Search, Bot, GitBranch,
} from 'lucide-react';
import { Service } from './types';
import { extraServices } from './services-extra';
import { serviceDetails } from './service-details';

const INR_PER_USD = 83;
const usd = (inr: number) => Math.round(inr / INR_PER_USD);

const coreServices_: Service[] = [
  { 
    id: "web", 
    slug: "web-development", 
    title: "Web Development", 
    tagline: "Custom marketing sites, portals, and web apps", 
    category: "Build", 
    priceRange: { inr: 40000, usd: usd(40000) }, 
    timeline: "3-8 weeks", 
    deliverables: ["Responsive design", "SEO foundation", "CMS integration", "Contact forms"], 
    tech: ["Next.js", "React"], 
    icon: Code2, 
    featured: true,
    whoFor: ["Businesses that need a high-converting website", "Startups launching a new product", "Companies with slow, outdated sites"],
    whoNotFor: ["Personal blogs (we recommend WordPress for those)", "Projects with a budget under ₹30,000"],
    problemsSolved: ["Sub-5 second load times killing conversions", "Bad mobile experience", "No way to edit your own content", "Poor SEO architecture"],
    relatedCaseStudies: ["hotel-direct-booking", "fintech-dashboard"]
  },
  { 
    id: "software", 
    slug: "software-development", 
    title: "Software Development", 
    tagline: "SaaS platforms and internal tools", 
    category: "Build", 
    priceRange: { inr: 150000, usd: usd(150000) }, 
    timeline: "6-16 weeks", 
    deliverables: ["Custom architecture", "User roles & auth", "API layer", "Database design"], 
    tech: ["Node.js", "PostgreSQL"], 
    icon: Zap, 
    featured: true,
    whoFor: ["Founders building a SaaS MVP", "Businesses needing custom internal dashboards", "Companies replacing spreadsheets with software"],
    whoNotFor: ["Companies looking for off-the-shelf ERP solutions", "Projects without a clear product manager"],
    problemsSolved: ["Manual data entry slowing down operations", "SaaS ideas stuck in the design phase", "Disconnected software tools that don't talk to each other"],
    relatedCaseStudies: ["fintech-dashboard"]
  },
  { 
    id: "app", 
    slug: "app-development", 
    title: "App Development", 
    tagline: "iOS and Android apps from one codebase", 
    category: "Build", 
    priceRange: { inr: 200000, usd: usd(200000) }, 
    timeline: "8-20 weeks", 
    deliverables: ["Cross-platform app", "Push notifications", "Store submission", "Backend API"], 
    tech: ["React Native", "Expo"], 
    icon: Smartphone, 
    featured: true,
    whoFor: ["Businesses with a web app that need a mobile presence", "Startups wanting to launch on both iOS and Android simultaneously"],
    whoNotFor: ["High-end 3D games", "Apps that rely on heavy background processing (native is better)"],
    problemsSolved: ["Paying twice for separate iOS and Android teams", "Complex app store submission processes"],
    relatedCaseStudies: []
  },
  { 
    id: "ecommerce", 
    slug: "ecommerce", 
    title: "E-Commerce", 
    tagline: "Stores and booking engines with zero commission", 
    category: "Build", 
    priceRange: { inr: 80000, usd: usd(80000) }, 
    timeline: "5-12 weeks", 
    deliverables: ["Product catalog", "Payment gateway", "Inventory sync", "Order management"], 
    tech: ["Shopify", "Stripe"], 
    icon: ShoppingBag, 
    featured: true,
    whoFor: ["D2C brands wanting full control over their store", "Hotels and clinics needing commission-free booking engines"],
    whoNotFor: ["Sellers who just want to list on Amazon/Flipkart", "Stores with fewer than 10 products"],
    problemsSolved: ["Paying 20%+ commissions to OTAs or marketplaces", "Slow checkout flows causing cart abandonment", "Inventory syncing issues"],
    relatedCaseStudies: ["hotel-direct-booking"]
  },
  
  // Remaining 10 services (Placeholders to keep the build happy)
  { id: "saas", slug: "saas-development", title: "SaaS Platforms", tagline: "Subscription software built to scale", category: "Build", priceRange: { inr: 300000, usd: usd(300000) }, timeline: "10-24 weeks", deliverables: ["Multi-tenant DB", "Billing integration", "Admin dashboard", "Customer portal"], tech: ["Next.js", "Prisma"], icon: Cloud, whoFor: [], whoNotFor: [], problemsSolved: [], relatedCaseStudies: [] },
  { id: "design", slug: "ui-ux", title: "UI/UX Design", tagline: "Research, wireframes, and design systems", category: "Design", priceRange: { inr: 30000, usd: usd(30000) }, timeline: "3-6 weeks", deliverables: ["Wireframes", "High-fidelity UI", "Component library", "Prototype"], tech: ["Figma", "Framer"], icon: PenTool, featured: true, whoFor: [], whoNotFor: [], problemsSolved: [], relatedCaseStudies: [] },
  { id: "brand", slug: "branding", title: "Brand Identity", tagline: "Logos, guidelines, and visual systems", category: "Design", priceRange: { inr: 25000, usd: usd(25000) }, timeline: "2-4 weeks", deliverables: ["Logo suite", "Color palette", "Typography", "Brand guidelines"], tech: ["Illustrator"], icon: Layout, whoFor: [], whoNotFor: [], problemsSolved: [], relatedCaseStudies: [] },
  { id: "ai", slug: "ai-automation", title: "AI & Automation", tagline: "LLM integrations and workflow automation", category: "Grow", priceRange: { inr: 100000, usd: usd(100000) }, timeline: "4-10 weeks", deliverables: ["Custom chatbot", "LLM API integration", "Workflow automation", "Data processing"], tech: ["OpenAI", "Python"], icon: Bot, featured: true, whoFor: [], whoNotFor: [], problemsSolved: [], relatedCaseStudies: [] },
  { id: "seo", slug: "seo", title: "SEO & Performance", tagline: "Rank higher, load faster", category: "Grow", priceRange: { inr: 20000, usd: usd(20000) }, timeline: "Ongoing", deliverables: ["Technical audit", "On-page SEO", "Speed optimization", "Monthly reports"], tech: ["Ahrefs", "GA4"], icon: Search, featured: true, whoFor: [], whoNotFor: [], problemsSolved: [], relatedCaseStudies: [] },
  { id: "marketing", slug: "digital-marketing", title: "Digital Marketing", tagline: "Paid ads, content, and analytics", category: "Grow", priceRange: { inr: 30000, usd: usd(30000) }, timeline: "Ongoing", deliverables: ["Google Ads", "Meta Ads", "Content strategy", "Analytics setup"], tech: ["Google Ads"], icon: Target, whoFor: [], whoNotFor: [], problemsSolved: [], relatedCaseStudies: [] },
  { id: "devops", slug: "devops", title: "Cloud & DevOps", tagline: "AWS, GCP, and CI/CD pipelines", category: "Maintain", priceRange: { inr: 50000, usd: usd(50000) }, timeline: "Ongoing", deliverables: ["Cloud architecture", "CI/CD pipelines", "Monitoring setup", "Security audits"], tech: ["AWS", "Docker"], icon: Server, featured: true, whoFor: [], whoNotFor: [], problemsSolved: [], relatedCaseStudies: [] },
  { id: "maintenance", slug: "maintenance", title: "Maintenance & Support", tagline: "SLAs, retainers, and audits", category: "Maintain", priceRange: { inr: 15000, usd: usd(15000) }, timeline: "Ongoing", deliverables: ["Bug fixes", "Security patches", "Database backups", "Priority support"], tech: ["Cloudflare"], icon: Clock, whoFor: [], whoNotFor: [], problemsSolved: [], relatedCaseStudies: [] },
  { id: "redesign", slug: "website-redesign", title: "Website Redesign", tagline: "Audit-led rebuilds and migrations", category: "Build", priceRange: { inr: 60000, usd: usd(60000) }, timeline: "4-8 weeks", deliverables: ["UX audit", "New visual design", "Content migration", "Redirect mapping"], tech: ["Next.js"], icon: GitBranch, whoFor: [], whoNotFor: [], problemsSolved: [], relatedCaseStudies: [] },
  { id: "mvp", slug: "mvp-development", title: "Product MVP", tagline: "Startup MVPs built for speed", category: "Build", priceRange: { inr: 250000, usd: usd(250000) }, timeline: "6-12 weeks", deliverables: ["Core features", "User testing", "Analytics", "Launch plan"], tech: ["React", "Node.js"], icon: Users, whoFor: [], whoNotFor: [], problemsSolved: [], relatedCaseStudies: [] },
];

/** Every service: the core list and the sixteen added for the full blueprint catalogue, each with its details merged in. */
export const allServices: Service[] = [...coreServices_, ...extraServices].map((svc) => ({ ...svc, ...serviceDetails[svc.slug] }));

export const coreServices: Service[] = allServices.filter((s) => s.featured);
