export interface PlanDefinition {
  id: 'free' | 'pro' | 'business' | 'enterprise';
  name: string;
  audience: string;
  monthlyPrice: number | null;
  annualPrice: number | null;
  annualMonthlyEquivalent: number | null;
  aiMonthlyQuota: string;
  aiQuotaNumber: number;
  savedProjectsLimit: string;
  teamSeats: string;
  supportLevel: string;
  features: string[];
  ctaLabel: string;
  highlighted?: boolean;
}

export const PRICING_PLANS: PlanDefinition[] = [
  {
    id: 'free',
    name: 'Free',
    audience: 'For individuals & students',
    monthlyPrice: 0,
    annualPrice: 0,
    annualMonthlyEquivalent: 0,
    aiMonthlyQuota: '25 AI requests / mo',
    aiQuotaNumber: 25,
    savedProjectsLimit: '10 saved projects',
    teamSeats: '1 seat',
    supportLevel: 'Community docs',
    features: [
      'All 14 browser-native tools unlimited',
      '25 server-side AI requests per month',
      'Local-only password & image processing',
      '10 cloud-synced saved projects',
      'Full JSON account data export',
    ],
    ctaLabel: 'Start Free',
  },
  {
    id: 'pro',
    name: 'Pro',
    audience: 'For creators & solo developers',
    monthlyPrice: 12,
    annualPrice: 115,
    annualMonthlyEquivalent: 9.58,
    aiMonthlyQuota: '500 AI requests / mo',
    aiQuotaNumber: 500,
    savedProjectsLimit: '250 saved projects',
    teamSeats: '1 seat',
    supportLevel: 'Priority email',
    features: [
      'Everything in Free',
      '500 AI requests per month via Gemini',
      '250 cloud-synced saved projects',
      'Priority access to upcoming PDF & invoice tools',
      'Stripe receipts & self-serve billing portal',
    ],
    ctaLabel: 'Upgrade with Stripe',
    highlighted: true,
  },
  {
    id: 'business',
    name: 'Business',
    audience: 'For scaling teams & agencies',
    monthlyPrice: 39,
    annualPrice: 374,
    annualMonthlyEquivalent: 31.17,
    aiMonthlyQuota: '2,500 AI requests / mo',
    aiQuotaNumber: 2500,
    savedProjectsLimit: '2,000 saved projects',
    teamSeats: 'Up to 10 seats',
    supportLevel: 'Dedicated support',
    features: [
      'Everything in Pro',
      '2,500 shared AI requests per month',
      '2,000 saved projects & team drafts',
      'Early access to CRM, webhooks & media tools',
      'Admin audit logs & role controls',
    ],
    ctaLabel: 'Start Business',
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    audience: 'For custom deployments',
    monthlyPrice: null,
    annualPrice: null,
    annualMonthlyEquivalent: null,
    aiMonthlyQuota: 'Custom volume',
    aiQuotaNumber: 100000,
    savedProjectsLimit: 'Custom retention',
    teamSeats: 'Unlimited seats',
    supportLevel: 'SLA & onboarding',
    features: [
      'Dedicated tenant deployment options',
      'Custom AI provider & quota governance',
      'Security review & data residency planning',
      'Annual invoicing & procurement support',
      'Custom tool module development',
    ],
    ctaLabel: 'Contact Sales',
  },
];

export const COMPARISON_ROWS: Array<{
  label: string;
  free: string;
  pro: string;
  business: string;
  enterprise: string;
}> = [
  { label: 'Native browser utilities', free: '14 unlimited', pro: '14 unlimited', business: '14 unlimited', enterprise: '14 + custom' },
  { label: 'Monthly AI requests', free: '25 / mo', pro: '500 / mo', business: '2,500 / mo', enterprise: 'Custom' },
  { label: 'Saved projects limit', free: '10 projects', pro: '250 projects', business: '2,000 projects', enterprise: 'Unlimited' },
  { label: 'Team seats', free: '1 seat', pro: '1 seat', business: 'Up to 10', enterprise: 'Unlimited' },
  { label: 'Opt-in tool history', free: 'Included', pro: 'Included', business: 'Included', enterprise: 'Policy-controlled' },
  { label: 'Stripe billing portal', free: '—', pro: 'Included', business: 'Included', enterprise: 'Invoice / PO' },
  { label: 'Support channel', free: 'Help docs', pro: 'Priority email', business: 'Dedicated queue', enterprise: 'Named SLA' },
];
