'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { Badge } from '@/components/ui/Badge';

import { 
  heroData as staticHero, 
  caseStudies as staticCases, 
  testimonials as staticTestimonials, 
  faqs as staticFaqs 
} from '@/content/site-data';
import { allServices as staticServices } from '@/content/services';

const staticTeamData = [
  { name: 'Hrishabh Singh', role: 'Founder & AI/AGI Engineer', bio: 'Specializing in AGI, AI...', linkedin: '#', github: '#' },
  { name: 'Pradeep Johari', role: 'Co-Founder & Field Manager', bio: 'Pradeep oversees...', linkedin: '#', github: '#' },
  { name: 'Divyanshu Singh', role: 'Frontend Developer', bio: 'Divyanshu turns...', linkedin: '#', github: '#' },
  { name: 'Himanshu Singh', role: 'Marketing Expert', bio: 'Himanshu drives...', linkedin: '#', github: '#' },
];

const staticPricing = [
  { name: 'Launch', price: 'Starts at ₹15,000', desc: 'Perfect for small businesses needing a high-converting presence.', features: ['5-10 pages', 'Mobile responsive', 'Contact form integration', 'Basic SEO setup', '30-day support'], missing: ['Custom CMS', 'AI Integrations', 'User accounts'], popular: false, cta: 'Start with Launch' },
  { name: 'Automate', price: 'Custom Quote', desc: 'For growing businesses needing custom software and AI automation.', features: ['10-20 pages or App', 'Custom CMS integration', 'AI Chatbot / Automation', 'Advanced SEO & Analytics', '60-day support'], missing: ['Enterprise architecture'], popular: true, cta: 'Scale with Automate' },
  { name: 'Scale', price: 'Custom Quote', desc: 'Complex web apps, SaaS platforms, and AGI systems.', features: ['Custom web app / SaaS', 'Advanced AI/AGI systems', 'Payment gateway', 'API integrations', '90-day support'], missing: [], popular: false, cta: 'Build with Scale' }
];

export default function AdminDashboard() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [activeTab, setActiveTab] = useState('leads');
  const [status, setStatus] = useState<'idle' | 'loading' | 'saved'>('idle');

  // Data states
  const [heroTitle, setHeroTitle] = useState(staticHero.title);
  const [heroDesc, setHeroDesc] = useState(staticHero.description);
  const [servicesData, setServicesData] = useState<any[]>(staticServices);
  const [casesData, setCasesData] = useState<any[]>(staticCases);
  const [teamData, setTeamData] = useState<any[]>(staticTeamData);
  const [pricingData, setPricingData] = useState<any[]>(staticPricing);
  const [testimonialsData, setTestimonialsData] = useState<any[]>(staticTestimonials);
  const [faqsData, setFaqsData] = useState<any[]>(staticFaqs);
  const [sliderData, setSliderData] = useState<string[]>([]);
  
  // Announcement State
  const [announcementText, setAnnouncementText] = useState('');
  const [announcementActive, setAnnouncementActive] = useState(true);

  const [leads, setLeads] = useState<any[]>([]);
  const [uploading, setUploading] = useState(false);

  // Security Modal States
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authCode, setAuthCode] = useState('');
  const [pendingSave, setPendingSave] = useState<{ key: string, data: any } | null>(null);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    setIsAuthenticated(true);
  }, []);

  // Session Timeout (15 minutes)
  useEffect(() => {
    if (!isAuthenticated) return;

    let timeout: NodeJS.Timeout;

    const resetTimer = () => {
      clearTimeout(timeout);
      timeout = setTimeout(() => {
        fetch('/api/v1/auth/logout', { method: 'POST' }).finally(() => { window.location.href = '/admin'; });
      }, 15 * 60 * 1000); 
    };

    window.addEventListener('mousemove', resetTimer);
    window.addEventListener('keydown', resetTimer);
    window.addEventListener('click', resetTimer);

    resetTimer();

    return () => {
      clearTimeout(timeout);
      window.removeEventListener('mousemove', resetTimer);
      window.removeEventListener('keydown', resetTimer);
      window.removeEventListener('click', resetTimer);
    };
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return;

    async function loadAll() {
      const heroRes = await fetch('/api/v1/admin/content/homepage');
      if (heroRes.status === 401) { window.location.href = '/admin'; return; }
      if (heroRes.ok) {
        const data = await heroRes.json() as any;
        if (data.content) {
          setHeroTitle(data.content.title || staticHero.title);
          setHeroDesc(data.content.description || staticHero.description);
        }
      }

      const servRes = await fetch('/api/v1/admin/content/services');
      if (servRes.status === 401) { window.location.href = '/admin'; return; }
      if (servRes.ok) {
        const data = await servRes.json() as any;
        if (data.content && data.content.length > 0) setServicesData(data.content);
      }

      const caseRes = await fetch('/api/v1/admin/content/caseStudies');
      if (caseRes.status === 401) { window.location.href = '/admin'; return; }
      if (caseRes.ok) {
        const data = await caseRes.json() as any;
        if (data.content && data.content.length > 0) setCasesData(data.content);
      }

      const teamRes = await fetch('/api/v1/admin/content/team');
      if (teamRes.status === 401) { window.location.href = '/admin'; return; }
      if (teamRes.ok) {
        const data = await teamRes.json() as any;
        if (data.content && data.content.length > 0) setTeamData(data.content);
      }

      const pricingRes = await fetch('/api/v1/admin/content/pricing');
      if (pricingRes.status === 401) { window.location.href = '/admin'; return; }
      if (pricingRes.ok) {
        const data = await pricingRes.json() as any;
        if (data.content && data.content.length > 0) setPricingData(data.content);
      }

      const testRes = await fetch('/api/v1/admin/content/testimonials');
      if (testRes.status === 401) { window.location.href = '/admin'; return; }
      if (testRes.ok) {
        const data = await testRes.json() as any;
        if (data.content && data.content.length > 0) setTestimonialsData(data.content);
      }

      const faqRes = await fetch('/api/v1/admin/content/faqs');
      if (faqRes.status === 401) { window.location.href = '/admin'; return; }
      if (faqRes.ok) {
        const data = await faqRes.json() as any;
        if (data.content && data.content.length > 0) setFaqsData(data.content);
      }

      const sliderRes = await fetch('/api/v1/admin/content/slider');
      if (sliderRes.status === 401) { window.location.href = '/admin'; return; }
      if (sliderRes.ok) {
        const data = await sliderRes.json() as any;
        if (data.content && data.content.length > 0) setSliderData(data.content);
      }

      const annRes = await fetch('/api/v1/admin/content/announcement');
      if (annRes.status === 401) { window.location.href = '/admin'; return; }
      if (annRes.ok) {
        const data = await annRes.json() as any;
        if (data.content) {
          setAnnouncementText(data.content.text || '');
          setAnnouncementActive(data.content.isActive !== false); 
        }
      }

      const leadsRes = await fetch('/api/v1/admin/leads');
      if (leadsRes.status === 401) { window.location.href = '/admin'; return; }
      if (leadsRes.ok) {
        const data = await leadsRes.json() as any;
        setLeads(data.leads || []);
      }
    }
    loadAll();
  }, [isAuthenticated]);

  // 1. Open Modal
  function requestSave(key: string, data: any) {
    setPendingSave({ key, data });
    setAuthCode('');
    setSaveError('');
    setShowAuthModal(true);
  }

  // 2. Confirm and Save with 2FA
  async function confirmSave(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingSave) return;
    
    setStatus('loading');
    setSaveError('');

    const res = await fetch(`/api/v1/admin/content/${encodeURIComponent(pendingSave.key)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        data: pendingSave.data,
        totpCode: authCode
      }),
    });

    if (res.ok) {
      setStatus('saved');
      setShowAuthModal(false);
      setPendingSave(null);
      setTimeout(() => setStatus('idle'), 2000);
    } else {
      const errorData = await res.json() as any;
      setSaveError(errorData.message || errorData.error || 'Invalid code');
      setStatus('idle');
    }
  }

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>, index: number | null, type: 'services' | 'cases' | 'team' | 'slider') {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    const formData = new FormData();
    formData.append('file', file);

    const res = await fetch('/api/v1/admin/uploads', { method: 'POST', body: formData });
    const data = await res.json() as any;
    
    if (data.success) {
      if (type === 'services' && index !== null) {
        const newData = [...servicesData];
        newData[index].imageUrl = data.url;
        setServicesData(newData);
      } else if (type === 'cases' && index !== null) {
        const newData = [...casesData];
        newData[index].imageUrl = data.url;
        setCasesData(newData);
      } else if (type === 'team' && index !== null) {
        const newData = [...teamData];
        newData[index].imageUrl = data.url;
        setTeamData(newData);
      } else if (type === 'slider') {
        setSliderData([...sliderData, data.url]);
      }
    }
    setUploading(false);
  }

  async function handleLogout() {
    await fetch('/api/v1/auth/logout', { method: 'POST' });
    window.location.href = '/admin';
  }

  if (!isAuthenticated) return <div className="p-24 text-center">Verifying...</div>;

  return (
    <div className="container-page py-12">
      <div className="flex justify-between items-center mb-8 border-b border-subtle pb-4">
        <h1 className="text-3xl font-bold">Nova CMS</h1>
        <div className="flex items-center gap-3">
          <Link href="/admin/dashboard/admins"><Button variant="secondary">Admins</Button></Link>
          <Button variant="secondary" onClick={handleLogout}>Logout</Button>
        </div>
      </div>

      <div className="grid md:grid-cols-4 gap-8">
        {/* Sidebar */}
        <div className="col-span-1 space-y-2">
          <Link href="/admin/dashboard/crm" className="block w-full text-left px-4 py-2 rounded-lg font-medium hover:bg-surface">CRM</Link>
          <Link href="/admin/dashboard/support" className="block w-full text-left px-4 py-2 rounded-lg font-medium hover:bg-surface">Support</Link>
          <Link href="/admin/dashboard/team" className="block w-full text-left px-4 py-2 rounded-lg font-medium hover:bg-surface">Team</Link>
          <Link href="/admin/dashboard/team/permissions" className="block w-full text-left px-4 py-2 rounded-lg font-medium hover:bg-surface">Permissions</Link>
          <Link href="/admin/dashboard/seo/keywords" className="block w-full text-left px-4 py-2 rounded-lg font-medium hover:bg-surface">Keyword coverage</Link>
          <Link href="/admin/dashboard/analytics" className="block w-full text-left px-4 py-2 rounded-lg font-medium hover:bg-surface">Analytics</Link>
          <Link href="/admin/dashboard/executive" className="block w-full text-left px-4 py-2 rounded-lg font-medium hover:bg-surface">Executive</Link>
          <Link href="/admin/dashboard/search" className="block w-full text-left px-4 py-2 rounded-lg font-medium hover:bg-surface">Search records</Link>
          <Link href="/admin/dashboard/projects" className="block w-full text-left px-4 py-2 rounded-lg font-medium hover:bg-surface">Projects</Link>
          <Link href="/admin/dashboard/sales" className="block w-full text-left px-4 py-2 rounded-lg font-medium hover:bg-surface">Sales &amp; finance</Link>
          <Link href="/admin/dashboard/security" className="block w-full text-left px-4 py-2 rounded-lg font-medium hover:bg-surface">Security</Link>
          <Link href="/admin/dashboard/follow-ups" className="block w-full text-left px-4 py-2 rounded-lg font-medium hover:bg-surface">Follow-ups</Link>
          <Link href="/admin/dashboard/maintenance" className="block w-full text-left px-4 py-2 rounded-lg font-medium hover:bg-surface">Maintenance</Link>
          <Link href="/admin/dashboard/consultations" className="block w-full text-left px-4 py-2 rounded-lg font-medium hover:bg-surface">Consultations</Link>
          <Link href="/admin/dashboard/ai" className="block w-full text-left px-4 py-2 rounded-lg font-medium hover:bg-surface">AI requests</Link>
          <Link href="/admin/dashboard/catalogue" className="block w-full text-left px-4 py-2 rounded-lg font-medium hover:bg-surface">Service catalogue</Link>
          <Link href="/admin/dashboard/proposal-templates" className="block w-full text-left px-4 py-2 rounded-lg font-medium hover:bg-surface">Proposal templates</Link>
          <Link href="/admin/dashboard/client-accounts" className="block w-full text-left px-4 py-2 rounded-lg font-medium hover:bg-surface">Client logins</Link>
          <Link href="/admin/dashboard/crm/lost" className="block w-full text-left px-4 py-2 rounded-lg font-medium hover:bg-surface">Lost deals</Link>
          <Link href="/admin/dashboard/crm/segments" className="block w-full text-left px-4 py-2 rounded-lg font-medium hover:bg-surface">Customer segments</Link>
          <Link href="/admin/dashboard/workflows" className="block w-full text-left px-4 py-2 rounded-lg font-medium hover:bg-surface">Workflows</Link>
          <Link href="/admin/dashboard/campaigns" className="block w-full text-left px-4 py-2 rounded-lg font-medium hover:bg-surface">Campaigns</Link>
          <Link href="/admin/dashboard/documents" className="block w-full text-left px-4 py-2 rounded-lg font-medium hover:bg-surface">Documents</Link>
          <Link href="/admin/dashboard/governance" className="block w-full text-left px-4 py-2 rounded-lg font-medium hover:bg-surface">Governance</Link>
          <Link href="/admin/dashboard/people" className="block w-full text-left px-4 py-2 rounded-lg font-medium hover:bg-surface">People</Link>
          <Link href="/admin/dashboard/subscriptions" className="block w-full text-left px-4 py-2 rounded-lg font-medium hover:bg-surface">Subscriptions</Link>
          <Link href="/admin/dashboard/marketing/roi" className="block w-full text-left px-4 py-2 rounded-lg font-medium hover:bg-surface">Channel ROI</Link>
          <Link href="/admin/dashboard/marketing/nurture" className="block w-full text-left px-4 py-2 rounded-lg font-medium hover:bg-surface">Nurture sequences</Link>
          <Link href="/admin/dashboard/ai-tasks" className="block w-full text-left px-4 py-2 rounded-lg font-medium hover:bg-surface">AI tasks</Link>
          <Link href="/admin/dashboard/integrations" className="block w-full text-left px-4 py-2 rounded-lg font-medium hover:bg-surface">Integrations</Link>
          <Link href="/admin/dashboard/lifecycle" className="block w-full text-left px-4 py-2 rounded-lg font-medium hover:bg-surface">Customer journey</Link>
          <Link href="/admin/dashboard/reports" className="block w-full text-left px-4 py-2 rounded-lg font-medium hover:bg-surface">Reports</Link>
          <Link href="/admin/dashboard/cms" className="block w-full text-left px-4 py-2 rounded-lg font-medium hover:bg-surface">CMS revisions</Link>
          <Link href="/admin/dashboard/cms-pages" className="block w-full text-left px-4 py-2 rounded-lg font-medium hover:bg-surface">Pages and site</Link>
          <Link href="/admin/dashboard/seo" className="block w-full text-left px-4 py-2 rounded-lg font-medium hover:bg-surface">SEO and redirects</Link>
          <Link href="/admin/dashboard/performance" className="block w-full text-left px-4 py-2 rounded-lg font-medium hover:bg-surface">Performance</Link>
          <button onClick={() => setActiveTab('leads')} className={`w-full text-left px-4 py-2 rounded-lg font-medium ${activeTab === 'leads' ? 'bg-brand text-white' : 'hover:bg-surface'}`}>Leads</button>
          <button onClick={() => setActiveTab('homepage')} className={`w-full text-left px-4 py-2 rounded-lg font-medium ${activeTab === 'homepage' ? 'bg-brand text-white' : 'hover:bg-surface'}`}>Homepage</button>
          <button onClick={() => setActiveTab('slider')} className={`w-full text-left px-4 py-2 rounded-lg font-medium ${activeTab === 'slider' ? 'bg-brand text-white' : 'hover:bg-surface'}`}>Slider</button>
          <button onClick={() => setActiveTab('announcement')} className={`w-full text-left px-4 py-2 rounded-lg font-medium ${activeTab === 'announcement' ? 'bg-brand text-white' : 'hover:bg-surface'}`}>Announcement</button>
          <button onClick={() => setActiveTab('services')} className={`w-full text-left px-4 py-2 rounded-lg font-medium ${activeTab === 'services' ? 'bg-brand text-white' : 'hover:bg-surface'}`}>Services</button>
          <button onClick={() => setActiveTab('cases')} className={`w-full text-left px-4 py-2 rounded-lg font-medium ${activeTab === 'cases' ? 'bg-brand text-white' : 'hover:bg-surface'}`}>Case Studies</button>
          <button onClick={() => setActiveTab('pricing')} className={`w-full text-left px-4 py-2 rounded-lg font-medium ${activeTab === 'pricing' ? 'bg-brand text-white' : 'hover:bg-surface'}`}>Pricing</button>
          <button onClick={() => setActiveTab('testimonials')} className={`w-full text-left px-4 py-2 rounded-lg font-medium ${activeTab === 'testimonials' ? 'bg-brand text-white' : 'hover:bg-surface'}`}>Testimonials</button>
          <button onClick={() => setActiveTab('faqs')} className={`w-full text-left px-4 py-2 rounded-lg font-medium ${activeTab === 'faqs' ? 'bg-brand text-white' : 'hover:bg-surface'}`}>FAQs</button>
          <button onClick={() => setActiveTab('team')} className={`w-full text-left px-4 py-2 rounded-lg font-medium ${activeTab === 'team' ? 'bg-brand text-white' : 'hover:bg-surface'}`}>Team</button>
        </div>

        {/* Main Area */}
        <div className="col-span-3">
          
          {activeTab === 'leads' && (
            <Card className="p-0 overflow-hidden">
              <table className="w-full text-left text-sm">
                <thead className="bg-surface">
                  <tr>
                    <th className="p-4">Name</th>
                    <th className="p-4">Email</th>
                    <th className="p-4">Budget</th>
                    <th className="p-4">Message</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-subtle">
                  {leads.map((lead) => (
                    <tr key={lead.id}>
                      <td className="p-4 font-bold">{lead.name}</td>
                      <td className="p-4">{lead.email}</td>
                      <td className="p-4"><Badge>{lead.budget}</Badge></td>
                      <td className="p-4 truncate max-w-xs">{lead.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}

          {activeTab === 'homepage' && (
            <Card className="p-8">
              <h2 className="text-xl font-bold mb-6">Homepage Settings</h2>
              <div className="space-y-6">
                <div>
                  <label className="text-sm font-medium mb-2 block">Hero Title</label>
                  <Textarea value={heroTitle} onChange={(e) => setHeroTitle(e.target.value)} rows={2} />
                </div>
                <div>
                  <label className="text-sm font-medium mb-2 block">Hero Description</label>
                  <Textarea value={heroDesc} onChange={(e) => setHeroDesc(e.target.value)} rows={4} />
                </div>
                <Button onClick={() => requestSave('homepage', { title: heroTitle, description: heroDesc })}>
                  Save Homepage
                </Button>
              </div>
            </Card>
          )}

          {activeTab === 'slider' && (
            <div className="space-y-4">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold">Homepage Slider</h2>
                <Button onClick={() => requestSave('slider', sliderData)}>Save Slider</Button>
              </div>
              
              <Card className="p-6">
                <p className="text-sm text-secondary mb-4">Upload up to 6 images for the homepage slider.</p>
                
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-6">
                  {sliderData.map((img, index) => (
                    <div key={index} className="relative aspect-video bg-surface border border-subtle rounded-xl overflow-hidden">
                      <img src={img} alt={`Slide ${index + 1}`} className="w-full h-full object-cover" />
                      <button 
                        onClick={() => {
                          const newData = [...sliderData];
                          newData.splice(index, 1);
                          setSliderData(newData);
                        }}
                        className="absolute top-2 right-2 bg-brand-danger-fill text-white p-1 rounded-full text-xs w-6 h-6 flex items-center justify-center hover:opacity-80"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>

                {sliderData.length < 6 && (
                  <div>
                    <label className="text-xs font-bold uppercase text-muted">Add New Image (Max 6)</label>
                    <Input 
                      type="file" 
                      onChange={(e) => handleImageUpload(e, null, 'slider')} 
                      disabled={uploading} 
                    />
                  </div>
                )}
              </Card>
            </div>
          )}

          {activeTab === 'announcement' && (
            <div className="space-y-4">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold">Announcement Bar</h2>
                <Button onClick={() => requestSave('announcement', { text: announcementText, isActive: announcementActive })}>
                  Save Announcement
                </Button>
              </div>
              
              <Card className="p-8">
                <div className="space-y-6">
                  <div>
                    <label className="text-sm font-medium mb-2 block">Announcement Text</label>
                    <Input 
                      value={announcementText} 
                      onChange={(e) => setAnnouncementText(e.target.value)} 
                      placeholder="e.g., Q4 slots are filling up fast. Book a call today!"
                    />
                  </div>
                  <div className="flex items-center gap-3">
                    <input 
                      type="checkbox" 
                      id="announcement-active"
                      checked={announcementActive}
                      onChange={(e) => setAnnouncementActive(e.target.checked)}
                      className="h-5 w-5 rounded border-subtle text-brand focus:ring-brand"
                    />
                    <label htmlFor="announcement-active" className="text-sm font-medium cursor-pointer">
                      Show Announcement Bar on Website
                    </label>
                  </div>
                </div>
              </Card>
            </div>
          )}

          {activeTab === 'services' && (
            <div className="space-y-4">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold">Services Manager</h2>
                <Button onClick={() => requestSave('services', servicesData)}>Save All Services</Button>
              </div>
              {servicesData.map((service, index) => (
                <Card key={index} className="p-6">
                  <div className="grid grid-cols-2 gap-4 mb-4">
                    <div>
                      <label className="text-xs font-bold uppercase text-muted">Title</label>
                      <Input value={service.title} onChange={(e) => {
                        const newData = [...servicesData];
                        newData[index].title = e.target.value;
                        setServicesData(newData);
                      }} />
                    </div>
                    <div>
                      <label className="text-xs font-bold uppercase text-muted">Price (INR)</label>
                      <Input type="number" value={service.priceRange?.inr || 0} onChange={(e) => {
                        const newData = [...servicesData];
                        newData[index].priceRange.inr = Number(e.target.value);
                        setServicesData(newData);
                      }} />
                    </div>
                  </div>
                  
                  <div className="mb-4">
                    <label className="text-xs font-bold uppercase text-muted">Tagline</label>
                    <Input value={service.tagline} onChange={(e) => {
                      const newData = [...servicesData];
                      newData[index].tagline = e.target.value;
                      setServicesData(newData);
                    }} />
                  </div>

                  <div className="grid grid-cols-2 gap-4 mb-4">
                    <div>
                      <label className="text-xs font-bold uppercase text-muted">Deliverables (Comma Separated)</label>
                      <Input 
                        value={service.deliverables?.join(', ') || ''} 
                        onChange={(e) => {
                          const newData = [...servicesData];
                          newData[index].deliverables = e.target.value.split(',').map((s: string) => s.trim());
                          setServicesData(newData);
                        }} 
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold uppercase text-muted">Tech Stack (Comma Separated)</label>
                      <Input 
                        value={service.tech?.join(', ') || ''} 
                        onChange={(e) => {
                          const newData = [...servicesData];
                          newData[index].tech = e.target.value.split(',').map((s: string) => s.trim());
                          setServicesData(newData);
                        }} 
                      />
                    </div>
                  </div>

                  <div className="mb-4">
                    <label className="text-xs font-bold uppercase text-muted">Image</label>
                    <div className="flex items-center gap-4 mt-2">
                      {service.imageUrl && <img src={service.imageUrl} className="h-12 w-12 object-cover rounded border border-subtle" />}
                      <Input type="file" onChange={(e) => handleImageUpload(e, index, 'services')} disabled={uploading} />
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}

          {activeTab === 'cases' && (
            <div className="space-y-4">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold">Case Studies Manager</h2>
                <Button onClick={() => requestSave('caseStudies', casesData)}>Save Case Studies</Button>
              </div>
              {casesData.map((c, index) => (
                <Card key={index} className="p-6">
                  <div className="grid grid-cols-2 gap-4 mb-4">
                    <div>
                      <label className="text-xs font-bold uppercase text-muted">Client Name</label>
                      <Input value={c.client} onChange={(e) => {
                        const newData = [...casesData];
                        newData[index].client = e.target.value;
                        setCasesData(newData);
                      }} />
                    </div>
                    <div>
                      <label className="text-xs font-bold uppercase text-muted">Title</label>
                      <Input value={c.title} onChange={(e) => {
                        const newData = [...casesData];
                        newData[index].title = e.target.value;
                        setCasesData(newData);
                      }} />
                    </div>
                  </div>
                  
                  <div className="mb-4">
                    <label className="text-xs font-bold uppercase text-muted">Problem</label>
                    <Textarea value={c.problem} onChange={(e) => {
                      const newData = [...casesData];
                      newData[index].problem = e.target.value;
                      setCasesData(newData);
                    }} rows={2} />
                  </div>

                  <div className="mb-4">
                    <label className="text-xs font-bold uppercase text-muted">Solution</label>
                    <Textarea value={c.solution} onChange={(e) => {
                      const newData = [...casesData];
                      newData[index].solution = e.target.value;
                      setCasesData(newData);
                    }} rows={2} />
                  </div>

                  <div className="mb-4">
                    <label className="text-xs font-bold uppercase text-muted">Metrics (Comma Separated)</label>
                    <Input value={c.results.map((r: any) => `${r.metric}, ${r.label}`).join(', ')} onChange={(e) => {
                       const parts = e.target.value.split(',');
                       const results = [];
                       for (let i = 0; i < parts.length; i += 2) {
                         if (parts[i] && parts[i+1]) results.push({ metric: parts[i].trim(), label: parts[i+1].trim() });
                       }
                       const newData = [...casesData];
                       newData[index].results = results;
                       setCasesData(newData);
                    }} />
                  </div>

                  <div className="mb-4">
                    <label className="text-xs font-bold uppercase text-muted">Image</label>
                    <div className="flex items-center gap-4 mt-2">
                      {c.imageUrl && <img src={c.imageUrl} className="h-12 w-12 object-cover rounded border border-subtle" />}
                      <Input type="file" onChange={(e) => handleImageUpload(e, index, 'cases')} disabled={uploading} />
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}

          {activeTab === 'pricing' && (
            <div className="space-y-4">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold">Pricing Manager</h2>
                <Button onClick={() => requestSave('pricing', pricingData)}>Save Pricing</Button>
              </div>
              {pricingData.map((tier, index) => (
                <Card key={index} className="p-6">
                  <div className="grid grid-cols-2 gap-4 mb-4">
                    <div>
                      <label className="text-xs font-bold uppercase text-muted">Tier Name</label>
                      <Input value={tier.name} onChange={(e) => {
                        const newData = [...pricingData];
                        newData[index].name = e.target.value;
                        setPricingData(newData);
                      }} />
                    </div>
                    <div>
                      <label className="text-xs font-bold uppercase text-muted">Price</label>
                      <Input value={tier.price} onChange={(e) => {
                        const newData = [...pricingData];
                        newData[index].price = e.target.value;
                        setPricingData(newData);
                      }} />
                    </div>
                  </div>

                  <div className="mb-4">
                    <label className="text-xs font-bold uppercase text-muted">Description</label>
                    <Input value={tier.desc} onChange={(e) => {
                      const newData = [...pricingData];
                      newData[index].desc = e.target.value;
                      setPricingData(newData);
                    }} />
                  </div>

                  <div className="grid grid-cols-2 gap-4 mb-4">
                    <div>
                      <label className="text-xs font-bold uppercase text-muted">Features (Comma Separated)</label>
                      <Input 
                        value={tier.features?.join(', ') || ''} 
                        onChange={(e) => {
                          const newData = [...pricingData];
                          newData[index].features = e.target.value.split(',').map((s: string) => s.trim());
                          setPricingData(newData);
                        }} 
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold uppercase text-muted">Missing Features (Comma Separated)</label>
                      <Input 
                        value={tier.missing?.join(', ') || ''} 
                        onChange={(e) => {
                          const newData = [...pricingData];
                          newData[index].missing = e.target.value.split(',').map((s: string) => s.trim());
                          setPricingData(newData);
                        }} 
                      />
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}

          {activeTab === 'testimonials' && (
            <div className="space-y-4">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold">Testimonials Manager</h2>
                <Button onClick={() => requestSave('testimonials', testimonialsData)}>Save Testimonials</Button>
              </div>
              {testimonialsData.map((t, index) => (
                <Card key={index} className="p-6">
                  <div className="grid grid-cols-2 gap-4 mb-4">
                    <div>
                      <label className="text-xs font-bold uppercase text-muted">Author Name</label>
                      <Input value={t.author} onChange={(e) => {
                        const newData = [...testimonialsData];
                        newData[index].author = e.target.value;
                        setTestimonialsData(newData);
                      }} />
                    </div>
                    <div>
                      <label className="text-xs font-bold uppercase text-muted">Role / Company</label>
                      <Input value={t.role} onChange={(e) => {
                        const newData = [...testimonialsData];
                        newData[index].role = e.target.value;
                        setTestimonialsData(newData);
                      }} />
                    </div>
                  </div>
                  <div className="mb-4">
                    <label className="text-xs font-bold uppercase text-muted">Quote</label>
                    <Textarea value={t.quote} onChange={(e) => {
                      const newData = [...testimonialsData];
                      newData[index].quote = e.target.value;
                      setTestimonialsData(newData);
                    }} rows={3} />
                  </div>
                </Card>
              ))}
            </div>
          )}

          {activeTab === 'faqs' && (
            <div className="space-y-4">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold">FAQ Manager</h2>
                <Button onClick={() => requestSave('faqs', faqsData)}>Save FAQs</Button>
              </div>
              {faqsData.map((faq, index) => (
                <Card key={index} className="p-6">
                  <div className="grid grid-cols-2 gap-4 mb-4">
                    <div>
                      <label className="text-xs font-bold uppercase text-muted">Category</label>
                      <Input value={faq.category} onChange={(e) => {
                        const newData = [...faqsData];
                        newData[index].category = e.target.value;
                        setFaqsData(newData);
                      }} />
                    </div>
                    <div>
                      <label className="text-xs font-bold uppercase text-muted">Question</label>
                      <Input value={faq.q} onChange={(e) => {
                        const newData = [...faqsData];
                        newData[index].q = e.target.value;
                        setFaqsData(newData);
                      }} />
                    </div>
                  </div>
                  <div className="mb-4">
                    <label className="text-xs font-bold uppercase text-muted">Answer</label>
                    <Textarea value={faq.a} onChange={(e) => {
                      const newData = [...faqsData];
                      newData[index].a = e.target.value;
                      setFaqsData(newData);
                    }} rows={3} />
                  </div>
                </Card>
              ))}
            </div>
          )}

          {activeTab === 'team' && (
            <div className="space-y-4">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold">Team Manager</h2>
                <Button onClick={() => requestSave('team', teamData)}>Save Team</Button>
              </div>
              {teamData.map((member, index) => (
                <Card key={index} className="p-6">
                  <div className="grid grid-cols-2 gap-4 mb-4">
                    <div>
                      <label className="text-xs font-bold uppercase text-muted">Name</label>
                      <Input value={member.name} onChange={(e) => {
                        const newData = [...teamData];
                        newData[index].name = e.target.value;
                        setTeamData(newData);
                      }} />
                    </div>
                    <div>
                      <label className="text-xs font-bold uppercase text-muted">Role</label>
                      <Input value={member.role} onChange={(e) => {
                        const newData = [...teamData];
                        newData[index].role = e.target.value;
                        setTeamData(newData);
                      }} />
                    </div>
                  </div>
                  <div className="mb-4">
                    <label className="text-xs font-bold uppercase text-muted">Bio</label>
                    <Textarea value={member.bio} onChange={(e) => {
                      const newData = [...teamData];
                      newData[index].bio = e.target.value;
                      setTeamData(newData);
                    }} rows={2} />
                  </div>
                  <div className="mb-4">
                    <label className="text-xs font-bold uppercase text-muted">Photo</label>
                    <div className="flex items-center gap-4 mt-2">
                      {member.imageUrl && <img src={member.imageUrl} className="h-12 w-12 object-cover rounded-full border border-subtle" />}
                      <Input type="file" onChange={(e) => handleImageUpload(e, index, 'team')} disabled={uploading} />
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}

        </div>
      </div>

      {/* SECURITY MODAL */}
      {showAuthModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <Card className="w-full max-w-sm p-8">
            <h3 className="text-xl font-bold mb-2 text-center">Security Check</h3>
            <p className="text-sm text-secondary text-center mb-6">Enter your 6-digit Authenticator code to save changes.</p>
            
            {saveError && <div className="bg-brand-danger/10 text-brand-danger text-sm p-3 rounded-lg mb-4 text-center">{saveError}</div>}
            
            <form onSubmit={confirmSave} className="space-y-4">
              <Input 
                type="text" 
                placeholder="000000" 
                value={authCode} 
                onChange={(e) => setAuthCode(e.target.value)} 
                required 
                maxLength={6}
                className="text-center text-2xl tracking-widest"
              />
              <div className="flex gap-2">
                <Button type="button" variant="secondary" className="w-full" onClick={() => setShowAuthModal(false)}>Cancel</Button>
                <Button type="submit" className="w-full" disabled={status === 'loading'}>
                  {status === 'loading' ? 'Verifying...' : 'Confirm'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

    </div>
  );
}
