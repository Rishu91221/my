import { LucideIcon } from 'lucide-react';

export interface NavLink { name: string; href: string; desc?: string; }
export interface NavColumn { title: string; links: NavLink[]; }
export interface NavFeature { title: string; desc: string; href: string; tag: string; }

export type ServiceCategory = 'Build' | 'Design' | 'Grow' | 'Maintain';

export interface Service {
  id: string;
  slug: string;
  title: string;
  tagline: string;
  category: ServiceCategory;
  priceRange: { inr: number; usd: number };
  timeline: string;
  deliverables: string[];
  tech: string[];
  subPages?: string[];
  icon: LucideIcon;
  featured?: boolean;
  whoFor: string[];
  whoNotFor: string[];
  problemsSolved: string[];
  relatedCaseStudies: string[];
  pricingModel?: string;
  enquiryWorkflow?: string[];
  faqs?: { q: string; a: string }[];
}

export interface Industry {
  slug: string;
  title: string;
  description: string;
  challenges: string[];
  solutions: string[];
  icon: LucideIcon;
}

export interface CaseStudy {
  slug: string;
  client: string;
  sector: string;
  service: string; // <-- Added this
  title: string;
  problem: string;
  solution: string;
  results: { metric: string; label: string }[];
  techStack: string[];
  timeline: string;
  quote?: { text: string; author: string; role: string };
}

export interface Testimonial {
  quote: string;
  author: string;
  role: string;
  rating: number;
  hasVideo?: boolean;
  videoUrl?: string;
}

export type FAQCategory =
  | 'Pricing' 
  | 'Timeline' 
  | 'Process' 
  | 'Technology' 
  | 'AI & Automation' // <-- Added this
  | 'Support' 
  | 'Legal';

export interface FAQ { q: string; a: string; category: FAQCategory; }

export interface Stat { value: string; label: string; }

export type TechCategory = 'Frontend' | 'Backend' | 'Database' | 'Cloud' | 'DevOps';

export interface Tech { 
  name: string; 
  category: TechCategory; 
  icon: LucideIcon; 
  iconName?: string; 
}

export interface EngagementModel { title: string; desc: string; icon: LucideIcon; }
export interface ProcessStep { n: string; title: string; desc: string; }

export interface Hero {
  badge: string;
  title: string;
  titleHighlight: string;
  description: string;
  primaryCta: { text: string; href: string };
  secondaryCta: { text: string; href: string };
  trustPoints: { text: string; icon: LucideIcon }[];
}

export interface SocialLink {
  name: string;
  href: string;
  icon: LucideIcon;
}

export interface Certification {
  name: string;
  href: string;
}
