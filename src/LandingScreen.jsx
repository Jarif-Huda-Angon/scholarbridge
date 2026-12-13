import React from 'react';
import {
  ArrowRight, CheckCircle, Globe, BrainCircuit, PenTool,
  LayoutDashboard, ShieldCheck, BookOpen
} from 'lucide-react';

export default function LandingScreen({ onSignIn, onGetStarted }) {
  return (
    <div className="min-h-screen bg-[#09080F] text-slate-200 font-sans selection:bg-purple-500/30 selection:text-purple-100">
      {/* Subtle Ambient Hero Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-[520px] bg-[radial-gradient(ellipse_at_top,rgba(124,58,237,0.16),transparent_65%)]"
      />

      {/* Top Navigation (3-Zone Contract) */}
      <header className="relative z-20 border-b border-slate-800/70 bg-[#09080F]/85 backdrop-blur-md sticky top-0">
        <div className="mx-auto max-w-6xl px-6 h-16 flex items-center justify-between gap-8">
          <a href="#top" className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <img
              src="/icon-192.png"
              alt="ScholarBridge logo"
              className="w-8 h-8 rounded-lg object-cover shrink-0 shadow-md"
            />
            <span className="text-lg font-bold text-white tracking-tight">ScholarBridge</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-400">
            <a href="#features" className="hover:text-white transition-colors whitespace-nowrap shrink-0">Features</a>
            <a href="#workflow" className="hover:text-white transition-colors whitespace-nowrap shrink-0">Workflow</a>
            <a href="#pricing" className="hover:text-white transition-colors whitespace-nowrap shrink-0">Pricing</a>
            <button
              type="button"
              onClick={onSignIn}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onSignIn}
              className="md:hidden text-xs font-semibold text-slate-300 hover:text-white px-2.5 py-2 whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={onGetStarted}
              className="bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs sm:text-sm font-semibold px-4 py-2 rounded-lg transition-colors whitespace-nowrap shrink-0 shadow-lg shadow-purple-700/20"
            >
              Get Started
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="relative z-10">
        {/* Hero Section */}
        <section className="mx-auto max-w-5xl px-6 pt-20 pb-20 md:pt-28 md:pb-24 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-purple-300/90 mb-5">
            ScholarBridge Platform · Academic Outreach CRM
          </p>

          <h1
            className="font-bold tracking-tight text-white mx-auto max-w-3xl leading-[1.08]"
            style={{ fontSize: 'clamp(2.5rem, 5.5vw, 4.25rem)', textWrap: 'balance' }}
          >
            Stop Guessing.{' '}
            <span className="block bg-gradient-to-r from-[#C084FC] via-[#A855F7] to-[#818CF8] bg-clip-text text-transparent">
              Start Applying.
            </span>
          </h1>

          <p className="mt-6 text-base md:text-lg text-slate-400 max-w-2xl mx-auto leading-relaxed">
            The AI workspace for MSc and PhD applicants. Verify university MOI policies and deadlines,
            match faculty labs, personalize cold emails from your Document Vault, and manage every
            scholarship in one pipeline.
          </p>

          <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
            <button
              type="button"
              onClick={onGetStarted}
              className="bg-[#0F0D18] hover:bg-[#191629] border border-purple-500/60 text-white font-semibold px-7 py-3.5 rounded-xl text-sm inline-flex items-center gap-2 transition-all shadow-[0_0_28px_rgba(168,85,247,0.28)] whitespace-nowrap shrink-0"
            >
              Start for Free <ArrowRight size={16} />
            </button>
            <button
              type="button"
              onClick={onSignIn}
              className="text-sm font-medium text-slate-400 hover:text-white px-4 py-2.5 transition-colors whitespace-nowrap shrink-0"
            >
              Sign in to existing workspace
            </button>
          </div>
        </section>

        {/* Core Capabilities Bento Grid */}
        <section id="features" className="mx-auto max-w-6xl px-6 py-16 md:py-24 border-t border-slate-800/60">
          <div className="text-center max-w-2xl mx-auto mb-14">
            <h2 className="text-3xl md:text-4xl font-bold text-white tracking-tight" style={{ textWrap: 'balance' }}>
              Built for rigorous academics.
            </h2>
            <p className="mt-3 text-sm md:text-base text-slate-400">
              Everything you need to turn cold outreach into funded graduate offers.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="md:col-span-2 bg-[#110F1B] border border-slate-800/80 rounded-2xl p-7 flex flex-col justify-between">
              <div>
                <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-300 mb-5">
                  <Globe size={20} />
                </div>
                <h3 className="text-xl font-bold text-white mb-2">
                  01. AI University Scout &amp; MOI Verification
                </h3>
                <p className="text-sm text-slate-400 leading-relaxed max-w-xl">
                  Filter by country, QS/THE ranking brackets (1–100 to 1000+), department, and Medium of
                  Instruction (MOI) acceptance. Live search checks official graduate admissions pages
                  and department intake deadlines before you save targets.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-slate-800/70 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400 tabular-nums">
                <span>MOI / IELTS Policy Checks</span>
                <span aria-hidden="true">·</span>
                <span>QS &amp; THE Ranking Brackets</span>
                <span aria-hidden="true">·</span>
                <span>14-Day Verified Cache</span>
              </div>
            </div>

            <div className="bg-[#110F1B] border border-slate-800/80 rounded-2xl p-7">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-300 mb-5">
                <BrainCircuit size={20} />
              </div>
              <h3 className="text-xl font-bold text-white mb-2">
                02. Faculty Discovery Engine
              </h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Find aligned professors inside each target university based on your degree, CGPA, and
                ongoing research—automatically excluding leads you already track.
              </p>
            </div>

            <div className="bg-[#110F1B] border border-slate-800/80 rounded-2xl p-7">
              <div className="w-10 h-10 rounded-xl bg-fuchsia-500/10 border border-fuchsia-500/20 flex items-center justify-center text-fuchsia-300 mb-5">
                <PenTool size={20} />
              </div>
              <h3 className="text-xl font-bold text-white mb-2">
                03. Deep-Context Drafting
              </h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Gemini reads your Document Vault (CV, SOP, proposal, research focus) to write tailored
                cold emails referencing each professor&apos;s latest publication—saved automatically to your workspace.
              </p>
            </div>

            <div className="md:col-span-2 bg-[#110F1B] border border-slate-800/80 rounded-2xl p-7 flex flex-col justify-between">
              <div>
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-300 mb-5">
                  <LayoutDashboard size={20} />
                </div>
                <h3 className="text-xl font-bold text-white mb-2">
                  04. Relational CRM &amp; Scholarship Vault
                </h3>
                <p className="text-sm text-slate-400 leading-relaxed max-w-xl">
                  Track outreach from Target Country down to each Lab and Kanban stage (Lead, Draft Ready,
                  Contacted, Follow-up, Replied, Accepted) alongside funding portals, deadlines, and result dates.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-slate-800/70 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
                <span>7-Stage Professors Kanban</span>
                <span aria-hidden="true">·</span>
                <span>7-Day Follow-up Alerts</span>
                <span aria-hidden="true">·</span>
                <span>One-Click Scholarship Portals</span>
              </div>
            </div>
          </div>
        </section>

        {/* 3-Step Workflow Section */}
        <section id="workflow" className="mx-auto max-w-6xl px-6 py-16 md:py-20 border-t border-slate-800/60">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div>
              <p className="text-xs font-bold text-purple-400 uppercase tracking-wider mb-2">01. Prepare</p>
              <h3 className="text-lg font-bold text-white mb-2 flex items-center gap-2">
                <BookOpen size={16} className="text-purple-400 shrink-0" /> Load Your Document Vault
              </h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Set your target degree (MSc or PhD), CGPA, CV summary, and research focus once so every
                search and email draft automatically stays aligned with your profile.
              </p>
            </div>
            <div>
              <p className="text-xs font-bold text-purple-400 uppercase tracking-wider mb-2">02. Verify</p>
              <h3 className="text-lg font-bold text-white mb-2 flex items-center gap-2">
                <ShieldCheck size={16} className="text-purple-400 shrink-0" /> Scout Universities &amp; Labs
              </h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Check QS/THE brackets, MOI acceptance, and department deadlines, then jump straight into
                discovering relevant professors at your shortlisted institutions.
              </p>
            </div>
            <div>
              <p className="text-xs font-bold text-purple-400 uppercase tracking-wider mb-2">03. Convert</p>
              <h3 className="text-lg font-bold text-white mb-2 flex items-center gap-2">
                <CheckCircle size={16} className="text-purple-400 shrink-0" /> Track Outreach &amp; Funding
              </h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Move professors across CRM stages on desktop or mobile, spot stalled threads after 7 days,
                and keep all scholarship applications and portals organized in one place.
              </p>
            </div>
          </div>
        </section>

        {/* Pricing Section */}
        <section id="pricing" className="mx-auto max-w-5xl px-6 py-16 md:py-24 border-t border-slate-800/60">
          <div className="text-center max-w-xl mx-auto mb-14">
            <h2 className="text-3xl md:text-4xl font-bold text-white tracking-tight">
              Simple, transparent pricing.
            </h2>
            <p className="mt-3 text-sm md:text-base text-slate-400">
              Invest in your academic future for less than the cost of a textbook.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-stretch">
            {/* Basic Plan */}
            <div className="bg-[#110F1B] border border-slate-800 rounded-2xl p-8 flex flex-col">
              <div className="pb-6 border-b border-slate-800/80">
                <p className="text-sm font-semibold text-slate-300">Basic</p>
                <div className="mt-3 flex items-baseline gap-2">
                  <span className="text-4xl font-bold text-white tabular-nums">Free</span>
                </div>
                <p className="mt-2 text-xs text-slate-400">Perfect for getting started.</p>
              </div>

              <ul className="py-6 space-y-3.5 text-sm text-slate-300 flex-1">
                <li className="flex items-center gap-2.5">
                  <CheckCircle size={16} className="text-slate-400 shrink-0" />
                  <span>10 AI drafts &amp; searches / week</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle size={16} className="text-slate-400 shrink-0" />
                  <span>AI University &amp; Professor discovery</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle size={16} className="text-slate-400 shrink-0" />
                  <span>Full CRM Kanban &amp; Scholarship Vault</span>
                </li>
              </ul>

              <button
                type="button"
                onClick={onGetStarted}
                className="w-full py-3 px-4 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors"
              >
                Get Started
              </button>
            </div>

            {/* Scholar Pro Plan */}
            <div className="relative bg-[#110F1B] border border-purple-500/60 rounded-2xl p-8 flex flex-col shadow-[0_0_40px_rgba(124,58,237,0.16)]">
              <span className="absolute -top-3 right-6 bg-[#7C3AED] text-white text-[10px] font-bold uppercase tracking-wider px-3 py-1 rounded-full">
                Most Popular
              </span>

              <div className="pb-6 border-b border-slate-800/80">
                <p className="text-sm font-semibold text-purple-200">Scholar Pro</p>
                <div className="mt-3 flex items-baseline gap-1.5 tabular-nums">
                  <span className="text-4xl font-bold text-white">$9.99</span>
                  <span className="text-xs text-slate-400">/mo</span>
                </div>
                <p className="mt-2 text-xs text-slate-400">For active multi-country candidates.</p>
              </div>

              <ul className="py-6 space-y-3.5 text-sm text-slate-200 flex-1">
                <li className="flex items-center gap-2.5">
                  <CheckCircle size={16} className="text-purple-400 shrink-0" />
                  <span>Unlimited AI outreach drafts</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle size={16} className="text-purple-400 shrink-0" />
                  <span>Live Google Search program verification</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle size={16} className="text-purple-400 shrink-0" />
                  <span>Cloud Document Vault synchronization</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle size={16} className="text-purple-400 shrink-0" />
                  <span>Priority research strategy support</span>
                </li>
              </ul>

              <button
                type="button"
                onClick={onGetStarted}
                className="w-full py-3 px-4 rounded-xl bg-[#0B0914] hover:bg-[#19152B] border border-purple-500/70 text-white text-sm font-semibold transition-colors shadow-[0_0_24px_rgba(168,85,247,0.22)]"
              >
                Start Free &amp; Upgrade Inside
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-800/70 bg-[#09080F] relative z-10">
        <div className="mx-auto max-w-6xl px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-2.5">
            <img
              src="/icon-192.png"
              alt="ScholarBridge logo"
              className="w-6 h-6 rounded-md object-cover shrink-0"
            />
            <span className="font-semibold text-slate-300">ScholarBridge</span>
          </div>

          <div className="flex items-center gap-6">
            <a href="/privacy.html" className="hover:text-slate-300 transition-colors">Privacy Policy</a>
            <a href="/delete-account.html" className="hover:text-slate-300 transition-colors">Delete Account</a>
            <span>© 2026 ScholarBridge. All rights reserved.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
