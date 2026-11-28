/**
 * Per-service detail: how it is priced, what happens after an enquiry, and the questions buyers ask (blueprint section 3:
 * each service needs its own description, deliverables, features, technologies, FAQs, case studies, pricing model and
 * enquiry workflow). Merged into every service in services.ts by slug.
 */
export type ServiceDetail = {
  pricingModel: string;
  enquiryWorkflow: string[];
  faqs: { q: string; a: string }[];
};

/** Every service in the same category shares its enquiry steps, so the steps match the way that kind of work runs. */
const BUILD_FLOW = [
  'Send a short brief through the contact or partnership form.',
  'We reply within one business day with the questions that shape scope.',
  'We send a fixed-scope proposal with a timeline, a price and the milestones.',
  'Kickoff is booked as soon as you approve the proposal and the first milestone is paid.',
];
const DESIGN_FLOW = [
  'Tell us about your product, users and the decisions you need to make.',
  'We run a discovery session and review any existing material you share.',
  'We send a proposal that names the research, design and handoff deliverables.',
  'Design starts with a kickoff workshop and a shared review schedule.',
];
const GROW_FLOW = [
  'Share your goals, current numbers and what has already been tried.',
  'We audit the basics and return a short plan with the measures we will track.',
  'We send a monthly retainer proposal with reporting and a named lead.',
  'The first sprint starts once the baseline and tracking are agreed.',
];
const MAINTAIN_FLOW = [
  'Tell us what runs today and what currently breaks or slows you down.',
  'We review access, the codebase and the hosting, and report what we found.',
  'We send a support or project proposal with response times in writing.',
  'Onboarding puts us on your alerts and support channel before any change.',
];

export const serviceDetails: Record<string, ServiceDetail> = {
  'web-development': {
    pricingModel: 'Fixed price per website, agreed before work starts. Content migration and extra pages are quoted separately.',
    enquiryWorkflow: BUILD_FLOW,
    faqs: [
      { q: 'Can we edit the content ourselves after launch?', a: 'Yes. Every page, article and image is managed in the Nova Horizon CMS, with drafts, scheduling and revision history.' },
      { q: 'Will the site be fast enough for search?', a: 'We target a Largest Contentful Paint under 2.5 seconds and check it in our performance budget before every release.' },
    ],
  },
  'software-development': {
    pricingModel: 'Fixed-scope build for the first release, then a monthly team or a fixed price per phase.',
    enquiryWorkflow: BUILD_FLOW,
    faqs: [
      { q: 'Who owns the code?', a: 'You do. The source code, documentation and infrastructure are handed over in your repository when the project closes.' },
      { q: 'How do you handle user accounts and permissions?', a: 'We design roles and permissions up front and enforce them on the server, with tenant isolation where the product needs it.' },
    ],
  },
  'app-development': {
    pricingModel: 'Fixed price for the first version per platform, with store submission included.',
    enquiryWorkflow: BUILD_FLOW,
    faqs: [
      { q: 'Do you publish the app to the stores for us?', a: 'Yes, including store listings, review responses and the first release notes.' },
      { q: 'Can the app work offline?', a: 'Where it matters to your users, yes. We design the sync and conflict rules during discovery.' },
    ],
  },
  ecommerce: {
    pricingModel: 'Fixed price for the storefront and catalogue, plus a per-month fee for hosting and payment gateway charges.',
    enquiryWorkflow: BUILD_FLOW,
    faqs: [
      { q: 'Which payment gateways do you integrate?', a: 'Gateways are chosen with you based on your market, fees and refund needs. We have integrated Razorpay and Stripe.' },
      { q: 'Can we manage orders and stock?', a: 'Orders, stock and refunds can be managed in the admin, with the accounting exports your finance team needs.' },
    ],
  },
  'saas-development': {
    pricingModel: 'Fixed price for the first product release, then a monthly team, with subscription billing set up in the first phase.',
    enquiryWorkflow: BUILD_FLOW,
    faqs: [
      { q: 'Do you build subscription billing?', a: 'Yes. Plans, trials, invoices and dunning are part of the first release when the product needs them.' },
      { q: 'How do you support multiple customers in one product?', a: 'Each customer is a tenant with data isolated at the database and API layers.' },
    ],
  },
  'ui-ux': {
    pricingModel: 'Fixed price per research and design phase, with a fixed number of review rounds.',
    enquiryWorkflow: DESIGN_FLOW,
    faqs: [
      { q: 'Do you test designs with real users?', a: 'Yes. We run short usability sessions and report the findings before the design is handed over.' },
      { q: 'Will you give us the design files?', a: 'Yes, with the components, tokens and a handoff guide that matches what engineers build.' },
    ],
  },
  branding: {
    pricingModel: 'Fixed price per identity package, covering logo, colour, type and guidelines.',
    enquiryWorkflow: DESIGN_FLOW,
    faqs: [
      { q: 'What do we receive at the end?', a: 'Logo files in every format, a colour and type system, and a brand guidelines document.' },
      { q: 'Can the identity work across the website and the product?', a: 'Yes. We build the identity as tokens, so the website and product use the same values.' },
    ],
  },
  'ai-automation': {
    pricingModel: 'Fixed price for the first automation, then a monthly fee for model usage, monitoring and changes.',
    enquiryWorkflow: BUILD_FLOW,
    faqs: [
      { q: 'Does a person approve sensitive actions?', a: 'Yes. Any action that changes money, customers or records can require a human approval step.' },
      { q: 'How do you control AI costs?', a: 'Usage and cost are logged per workflow, with limits you set in advance.' },
    ],
  },
  seo: {
    pricingModel: 'Fixed price for the audit and fixes, then a monthly retainer for content and technical work.',
    enquiryWorkflow: GROW_FLOW,
    faqs: [
      { q: 'How long until we see results?', a: 'Technical fixes show within weeks. Rankings for competitive terms usually take several months.' },
      { q: 'Will you change our URLs?', a: 'Only where it is needed, and always with redirects that keep existing links working.' },
    ],
  },
  'digital-marketing': {
    pricingModel: 'Monthly retainer covering channel management, creative and reporting, with ad spend paid directly by you.',
    enquiryWorkflow: GROW_FLOW,
    faqs: [
      { q: 'Do you manage our ad spend?', a: 'We manage the campaigns. The spend is paid to the platform by you, so you always see the real invoice.' },
      { q: 'What reports will we receive?', a: 'A monthly report with the measures agreed at the start, and a short call to review them.' },
    ],
  },
  devops: {
    pricingModel: 'Fixed price for the pipeline and environment setup, then a monthly fee for operation.',
    enquiryWorkflow: MAINTAIN_FLOW,
    faqs: [
      { q: 'Will deployments cause downtime?', a: 'We design rolling deployments and rollbacks so releases go out without taking the service down.' },
      { q: 'Do you have a disaster recovery plan?', a: 'Yes. We set recovery targets with you and test restores before they are needed.' },
    ],
  },
  maintenance: {
    pricingModel: 'Monthly support plan with fixed response times, billed in advance.',
    enquiryWorkflow: MAINTAIN_FLOW,
    faqs: [
      { q: 'What response times do you commit to?', a: 'Each plan states response and resolution times in writing. Critical incidents have their own, faster path.' },
      { q: 'Can we add features under the plan?', a: 'Small changes are included. Larger work is quoted as a separate project.' },
    ],
  },
  'website-redesign': {
    pricingModel: 'Fixed price for the redesign, with the existing content and search rankings protected through migration.',
    enquiryWorkflow: BUILD_FLOW,
    faqs: [
      { q: 'Will we lose our search rankings?', a: 'We map every old URL to its new one with redirects, and check rankings before and after launch.' },
      { q: 'Can we keep parts of the current site?', a: 'Yes. We keep what works and rebuild what does not, after an audit of the current site.' },
    ],
  },
  'mvp-development': {
    pricingModel: 'Fixed price for a validated first version with a defined scope, usually delivered in under twelve weeks.',
    enquiryWorkflow: BUILD_FLOW,
    faqs: [
      { q: 'What is included in an MVP?', a: 'The smallest set of features that tests your core idea with real users, with analytics from day one.' },
      { q: 'Can the MVP become the full product?', a: 'Yes. We build it on the same architecture the full product uses, so nothing is thrown away.' },
    ],
  },
  'android-development': {
    pricingModel: 'Fixed price per Android app for the first release, including Play Store submission.',
    enquiryWorkflow: BUILD_FLOW,
    faqs: [
      { q: 'Do you support older Android devices?', a: 'We agree a minimum Android version during discovery, based on where your users are.' },
      { q: 'Who publishes the app?', a: 'We prepare and submit the Play Store listing, and you approve it before it goes live.' },
    ],
  },
  'ios-development': {
    pricingModel: 'Fixed price per iOS app for the first release, including App Store submission.',
    enquiryWorkflow: BUILD_FLOW,
    faqs: [
      { q: 'Do you handle App Store review?', a: 'Yes. We prepare the submission, answer review questions and manage resubmissions.' },
      { q: 'Can you support iPad as well as iPhone?', a: 'Yes, where the product needs it. It is agreed during discovery.' },
    ],
  },
  'cross-platform-development': {
    pricingModel: 'Fixed price for one codebase delivered to both Android and iOS, with store submission for both.',
    enquiryWorkflow: BUILD_FLOW,
    faqs: [
      { q: 'Is a cross-platform app as good as a native one?', a: 'For most business apps, yes. We recommend native only where the device features demand it.' },
      { q: 'Can we add a web version later?', a: 'Yes. The shared logic can power a web app without a rewrite.' },
    ],
  },
  'desktop-software': {
    pricingModel: 'Fixed price per desktop application, with installer packaging for each operating system.',
    enquiryWorkflow: BUILD_FLOW,
    faqs: [
      { q: 'Do you build Windows installers?', a: 'Yes. We package the application as an EXE installer, with updates delivered through a signed channel.' },
      { q: 'Can the desktop app work offline?', a: 'Yes. Local storage and sync are designed in during discovery.' },
    ],
  },
  'enterprise-software': {
    pricingModel: 'Fixed price per phase, with a dedicated team for the programme and a named delivery lead.',
    enquiryWorkflow: BUILD_FLOW,
    faqs: [
      { q: 'How do you work with our existing systems?', a: 'Integration is designed first. We agree the interfaces, data flows and security rules before building.' },
      { q: 'Can you meet our compliance requirements?', a: 'We work to the standards you name, and document the controls they require.' },
    ],
  },
  'crm-development': {
    pricingModel: 'Fixed price for the first release, covering the pipeline, contacts and reporting you need.',
    enquiryWorkflow: BUILD_FLOW,
    faqs: [
      { q: 'Can the CRM replace our spreadsheets?', a: 'That is the usual goal. We import your existing data and check it before the switch.' },
      { q: 'Does it connect to our email and calendar?', a: 'Email and calendar integrations are part of the scope when you need them.' },
    ],
  },
  'erp-development': {
    pricingModel: 'Phased fixed price, with each module (finance, inventory, operations) priced separately.',
    enquiryWorkflow: BUILD_FLOW,
    faqs: [
      { q: 'Can we start with one module?', a: 'Yes. Most clients start with finance or inventory and add modules as they go.' },
      { q: 'How is our data kept safe?', a: 'Role-based access, audit logs and encrypted storage are part of the core design.' },
    ],
  },
  'hrms-lms': {
    pricingModel: 'Fixed price for HR or learning modules, with per-user hosting if you want us to run it.',
    enquiryWorkflow: BUILD_FLOW,
    faqs: [
      { q: 'Does it cover leave, payroll and performance?', a: 'We build the modules you need. Payroll is usually integrated with your existing provider.' },
      { q: 'Can we track training and certificates?', a: 'Yes. Courses, completions and certificates are part of the learning module.' },
    ],
  },
  'custom-dashboards': {
    pricingModel: 'Fixed price per dashboard, with the data connections and refresh schedule agreed in advance.',
    enquiryWorkflow: BUILD_FLOW,
    faqs: [
      { q: 'Which data sources can you connect?', a: 'Databases, spreadsheets, APIs and the tools you already use. We confirm access during discovery.' },
      { q: 'Can people filter and export the data?', a: 'Yes. Filters, saved views and exports are built in, within the permissions you set.' },
    ],
  },
  'api-development': {
    pricingModel: 'Fixed price per integration, with a fixed price for documentation and a test environment.',
    enquiryWorkflow: BUILD_FLOW,
    faqs: [
      { q: 'Do you document the API?', a: 'Yes. Every endpoint is documented, versioned and tested before release.' },
      { q: 'How do you secure the API?', a: 'Authentication, rate limits, input validation and audit logging are standard on every API we build.' },
    ],
  },
  'product-design': {
    pricingModel: 'Fixed price per product design phase, covering research, flows and the interface system.',
    enquiryWorkflow: DESIGN_FLOW,
    faqs: [
      { q: 'Do you design for mobile as well as desktop?', a: 'Yes. Every product is designed responsively, and mobile layouts are reviewed before desktop.' },
      { q: 'Will the design match what engineers build?', a: 'We design with the same components and tokens the code uses, so the handoff is exact.' },
    ],
  },
  'cloud-engineering': {
    pricingModel: 'Fixed price for the cloud setup, then a monthly fee for operation and cost management.',
    enquiryWorkflow: MAINTAIN_FLOW,
    faqs: [
      { q: 'Which cloud providers do you work with?', a: 'We work with the major providers. The choice is made with you based on cost, region and compliance needs.' },
      { q: 'How do you control cloud costs?', a: 'We set budgets and alerts, and review spend monthly.' },
    ],
  },
  'database-engineering': {
    pricingModel: 'Fixed price for the schema and migration work, then a monthly fee for backups and tuning.',
    enquiryWorkflow: MAINTAIN_FLOW,
    faqs: [
      { q: 'Can you improve a slow database?', a: 'Yes. We start with query analysis and indexing before any structural change.' },
      { q: 'Are backups tested?', a: 'Yes. Restores are tested on a schedule, not only assumed to work.' },
    ],
  },
  cybersecurity: {
    pricingModel: 'Fixed price for the security assessment, then a monthly fee for monitoring and remediation.',
    enquiryWorkflow: MAINTAIN_FLOW,
    faqs: [
      { q: 'What does an assessment cover?', a: 'Application code, infrastructure, access controls and the processes around them, with a prioritised fix list.' },
      { q: 'Do you help with compliance?', a: 'We map controls to the standards you need and document the evidence.' },
    ],
  },
  'software-testing-qa': {
    pricingModel: 'Fixed price per test plan, or a monthly team for continuous testing.',
    enquiryWorkflow: MAINTAIN_FLOW,
    faqs: [
      { q: 'Do you automate tests?', a: 'Yes. Critical journeys are automated with end-to-end tests that run on every change.' },
      { q: 'Do you test on real devices?', a: 'Yes, on the devices and browsers your users run.' },
    ],
  },
  'legacy-modernization': {
    pricingModel: 'Phased fixed price, with each phase covering one part of the system.',
    enquiryWorkflow: MAINTAIN_FLOW,
    faqs: [
      { q: 'Do we have to stop the current system?', a: 'No. We move functions over in stages, so the business keeps running.' },
      { q: 'What happens to our data?', a: 'Data is migrated and checked against the old system before each switch-over.' },
    ],
  },
  'ai-application-development': {
    pricingModel: 'Fixed price for discovery and the first release, then a monthly fee for support. Model usage is billed separately and shown in the proposal.',
    enquiryWorkflow: BUILD_FLOW,
    faqs: [
      { q: 'Which AI models do you use?', a: 'We choose the model with you based on quality, cost, data location and the rules your business must follow.' },
      { q: 'How do you check that answers are right?', a: 'We agree test questions with your team and measure answers against them before each release.' },
    ],
  },
};
