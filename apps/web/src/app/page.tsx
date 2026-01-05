import Link from "next/link";
import {
  Brain,
  Calendar,
  MessageSquare,
  BarChart3,
  Shield,
  Network,
} from "lucide-react";

const features = [
  {
    icon: Brain,
    title: "Intelligent Candidate Matching",
    description:
      "AI-powered resume parsing extracts skills, experience, and qualifications automatically",
  },
  {
    icon: Calendar,
    title: "Automated Interview Scheduling",
    description:
      "Self-service calendar booking with timezone intelligence eliminates scheduling friction",
  },
  {
    icon: MessageSquare,
    title: "Unified Communication Hub",
    description:
      "Email, SMS, and in-platform messaging in one place with complete conversation history",
  },
  {
    icon: BarChart3,
    title: "Real-time Analytics",
    description:
      "Track pipeline health, time-to-hire, and source performance with actionable insights",
  },
  {
    icon: Shield,
    title: "Enterprise Security",
    description:
      "SOC 2 Type II certified, GDPR compliant, with end-to-end encryption",
  },
  {
    icon: Network,
    title: "Seamless Integrations",
    description:
      "Native integrations with LinkedIn, job boards, calendars, and HRIS platforms",
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white">
      {/* Header */}
      <header className="border-b border-slate-200">
        <div className="max-w-content mx-auto px-lg py-md flex items-center justify-between">
          <img src="/SM_Logo.png" alt="SecureMax" className="h-10 w-auto" />
          <nav className="hidden md:flex items-center gap-lg">
            <Link href="#features" className="text-small text-slate-500 hover:text-charcoal">
              Features
            </Link>
            <Link href="#pricing" className="text-small text-slate-500 hover:text-charcoal">
              Pricing
            </Link>
            <Link href="/docs" className="text-small text-slate-500 hover:text-charcoal">
              Docs
            </Link>
            <Link href="/login" className="text-small text-slate-500 hover:text-charcoal">
              Sign In
            </Link>
            <Link href="/demo" className="btn-primary text-small h-10">
              Request Demo
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero Section */}
      <section className="py-4xl">
        <div className="max-w-content mx-auto px-lg text-center">
          <h1 className="text-display text-deep-indigo mb-xl">SecureMax</h1>
          <p className="text-h2 font-normal text-slate-500 mb-2xl max-w-reading mx-auto">
            Enterprise recruitment without the complexity
          </p>
          <div className="flex items-center justify-center gap-md mb-4xl">
            <Link href="/demo" className="btn-primary">
              Request Demo
            </Link>
            <Link href="/docs" className="btn-secondary">
              View Documentation
            </Link>
          </div>
          <div className="max-w-5xl mx-auto rounded-lg overflow-hidden shadow-card border border-slate-200">
            <div className="bg-slate-100 h-[500px] flex items-center justify-center text-slate-400">
              <p className="text-body">Dashboard Preview</p>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="py-4xl bg-slate-50">
        <div className="max-w-content mx-auto px-lg">
          <h2 className="text-h1 text-center mb-3xl">Built for Modern Hiring</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-xl">
            {features.map((feature) => (
              <div
                key={feature.title}
                className="card-interactive"
              >
                <feature.icon className="w-6 h-6 text-deep-indigo mb-md" />
                <h3 className="text-h3 mb-sm">{feature.title}</h3>
                <p className="text-body text-slate-500">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <section id="pricing" className="py-4xl">
        <div className="max-w-content mx-auto px-lg">
          <h2 className="text-h1 text-center mb-3xl">Transparent Pricing</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-xl max-w-5xl mx-auto">
            {/* Starter */}
            <div className="card">
              <div className="mb-lg">
                <h3 className="text-tiny uppercase tracking-wider text-slate-500 mb-sm">
                  Starter
                </h3>
                <div className="text-h1 text-deep-indigo">$49</div>
                <p className="text-small text-slate-500">per user/month</p>
              </div>
              <ul className="space-y-md mb-xl text-body text-slate-600">
                <li>Core ATS features</li>
                <li>10 active jobs</li>
                <li>Basic analytics</li>
                <li>Email support</li>
              </ul>
              <button className="btn-secondary w-full">Start Trial</button>
            </div>

            {/* Professional */}
            <div className="card border-accent-blue border-2">
              <div className="mb-lg">
                <h3 className="text-tiny uppercase tracking-wider text-accent-blue mb-sm">
                  Professional
                </h3>
                <div className="text-h1 text-deep-indigo">$99</div>
                <p className="text-small text-slate-500">per user/month</p>
              </div>
              <ul className="space-y-md mb-xl text-body text-slate-600">
                <li>Everything in Starter</li>
                <li>Unlimited jobs</li>
                <li>Advanced analytics</li>
                <li>Priority support</li>
                <li>API access</li>
              </ul>
              <button className="btn-primary w-full">Start Trial</button>
            </div>

            {/* Enterprise */}
            <div className="card">
              <div className="mb-lg">
                <h3 className="text-tiny uppercase tracking-wider text-slate-500 mb-sm">
                  Enterprise
                </h3>
                <div className="text-h1 text-deep-indigo">Custom</div>
                <p className="text-small text-slate-500">contact us</p>
              </div>
              <ul className="space-y-md mb-xl text-body text-slate-600">
                <li>Everything in Professional</li>
                <li>Dedicated support</li>
                <li>Custom integrations</li>
                <li>SLA guarantees</li>
                <li>On-premise option</li>
              </ul>
              <button className="btn-secondary w-full">Contact Sales</button>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-slate-50 py-3xl border-t border-slate-200">
        <div className="max-w-content mx-auto px-lg">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-xl mb-2xl">
            <div>
              <h4 className="text-small font-semibold mb-md">Product</h4>
              <ul className="space-y-sm">
                <li><Link href="#" className="text-small text-slate-500 hover:text-deep-indigo">Features</Link></li>
                <li><Link href="#" className="text-small text-slate-500 hover:text-deep-indigo">Pricing</Link></li>
                <li><Link href="#" className="text-small text-slate-500 hover:text-deep-indigo">Security</Link></li>
                <li><Link href="#" className="text-small text-slate-500 hover:text-deep-indigo">API Docs</Link></li>
              </ul>
            </div>
            <div>
              <h4 className="text-small font-semibold mb-md">Company</h4>
              <ul className="space-y-sm">
                <li><Link href="#" className="text-small text-slate-500 hover:text-deep-indigo">About</Link></li>
                <li><Link href="#" className="text-small text-slate-500 hover:text-deep-indigo">Careers</Link></li>
                <li><Link href="#" className="text-small text-slate-500 hover:text-deep-indigo">Contact</Link></li>
              </ul>
            </div>
            <div>
              <h4 className="text-small font-semibold mb-md">Legal</h4>
              <ul className="space-y-sm">
                <li><Link href="#" className="text-small text-slate-500 hover:text-deep-indigo">Privacy</Link></li>
                <li><Link href="#" className="text-small text-slate-500 hover:text-deep-indigo">Terms</Link></li>
                <li><Link href="#" className="text-small text-slate-500 hover:text-deep-indigo">GDPR</Link></li>
              </ul>
            </div>
            <div>
              <img src="/SM_Logo.png" alt="SecureMax" className="h-8 w-auto mb-sm" />
              <p className="text-small text-slate-500">
                Building secure futures together
              </p>
            </div>
          </div>
          <div className="text-center text-small text-slate-400">
            © 2025 SecureMax. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  );
}
