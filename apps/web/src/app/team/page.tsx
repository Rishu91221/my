import { serverCopy } from '@/lib/site-copy';

import Link from 'next/link';
import { Linkedin, Github } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { readContent } from '@/lib/cms';

export const metadata = { title: 'Our Team' };
export const revalidate = 0; // Temporarily set to 0 so it updates instantly

const staticTeam = [
  { name: 'Hrishabh Singh', role: 'Founder & AI/AGI Engineer', bio: 'Specializing in AGI, AI, and advanced automation. Hrishabh leads the technical vision, building intelligent systems that scale businesses.', linkedin: '#', github: '#' },
  { name: 'Pradeep Johari', role: 'Co-Founder & Field Manager', bio: 'Pradeep oversees ground operations and client management, ensuring that our digital solutions solve real-world business problems.', linkedin: '#', github: '#' },
  { name: 'Divyanshu Singh', role: 'Frontend Developer & UI Sketcher', bio: 'Divyanshu turns complex designs into pixel-perfect, high-performance interfaces using Next.js and React.', linkedin: '#', github: '#' },
  { name: 'Himanshu Singh', role: 'Marketing Expert', bio: 'Himanshu drives growth, SEO, and user acquisition strategies to ensure our clients get maximum ROI from their digital assets.', linkedin: '#', github: '#' },
];

export default async function TeamPage() {
  const copy = await serverCopy();
  let team = staticTeam;

  try {
    const content = await readContent<any>('team');
    if (content) {
      team = content;
    }
  } catch (e) {}

  return (
    <div className="container-page py-24 max-w-5xl">
      <div className="max-w-3xl mb-16">
        <Badge className="mb-4">{copy.t('team.the-builders')}</Badge>
        <h1 className="text-h1 mb-6">{copy.t('team.meet-the-team')}</h1>
        <p className="text-lg text-secondary">
          We are a team of engineers, AI specialists, and designers based in Varanasi, building high-performance software for clients globally. No middlemen—just the people actually building your product.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-8">
        {team.map((member: any) => (
          <Card key={member.name} className="p-8 bg-surface flex flex-col items-center text-center group hover:border-brand/50 transition-colors">
            
            {/* THE BEAUTIFUL GRADIENT BORDER */}
            <div className="p-1 rounded-full bg-brand-gradient group-hover:shadow-glow transition-all duration-300 mb-6">
              <div className="h-40 w-40 rounded-full overflow-hidden bg-base flex items-center justify-center">
                {member.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img 
                    src={member.imageUrl} 
                    alt={member.name} 
                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" 
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-4xl font-bold text-muted bg-surface">
                    {member.name.charAt(0)}
                  </div>
                )}
              </div>
            </div>

            <h2 className="text-2xl font-bold mb-1">{member.name}</h2>
            <div className="text-brand font-semibold text-sm mb-4 uppercase tracking-wider">{member.role}</div>
            <p className="text-secondary leading-relaxed mb-6">{member.bio}</p>
            
            <div className="flex gap-4 mt-auto">
              <a href={member.linkedin} className="flex items-center gap-2 text-sm text-muted hover:text-brand transition-colors">
                <Linkedin className="h-4 w-4" /> LinkedIn
              </a>
              <a href={member.github} className="flex items-center gap-2 text-sm text-muted hover:text-brand transition-colors">
                <Github className="h-4 w-4" /> GitHub
              </a>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
