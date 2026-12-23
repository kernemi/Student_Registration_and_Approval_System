import { Link, Navigate } from 'react-router-dom';
import { Button } from '../design-system/index.js';
import { homePathForRole, useAuth } from '../state/AuthContext.js';

const features = [
  {
    title: 'Apply online',
    description: 'Create your application, save drafts, and submit when everything is ready.',
    icon: (
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
      </svg>
    ),
  },
  {
    title: 'Upload documents',
    description: 'Attach transcripts and identification securely as part of your application.',
    icon: (
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path strokeLinecap="round" strokeLinejoin="round" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
      </svg>
    ),
  },
  {
    title: 'Track decisions',
    description: 'Follow review progress, respond to feedback, and see your registration status.',
    icon: (
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
  },
];

const steps = [
  { number: '01', title: 'Create your profile', text: 'Sign in and start a new application.' },
  { number: '02', title: 'Submit for review', text: 'Upload required documents and send your application.' },
  { number: '03', title: 'Complete registration', text: 'Pay the registration fee after approval and get confirmed.' },
];

function BrandMark({ className = 'h-10 w-10' }: { className?: string }) {
  return (
    <span
      className={`inline-flex items-center justify-center rounded-xl bg-[#134E4A] text-white shadow-sm ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 7c4-4 8-4 12 0s8 4 4 10" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 17c4-4 8-4 12 0" opacity="0.75" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M7 7h3v3M17 17h-3v-3" />
      </svg>
    </span>
  );
}

export function LandingPage() {
  const { status, user } = useAuth();

  if (status === 'authenticated' && user) {
    return <Navigate to={homePathForRole(user.role)} replace />;
  }

  return (
    <div className="min-h-screen bg-[#F0FDFA] text-[#1F2937]">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <Link to="/" className="flex items-center gap-3 no-underline">
          <BrandMark />
          <div>
            <p className="m-0 text-sm font-bold tracking-tight text-[#134E4A]">UniFlow</p>
            <p className="m-0 text-xs text-slate-500">Student registration portal</p>
          </div>
        </Link>
        <Link to="/login">
          <Button variant="secondary">Sign in</Button>
        </Link>
      </header>

      <main>
        <section className="mx-auto grid w-full max-w-6xl gap-10 px-4 pb-14 pt-6 sm:px-6 lg:grid-cols-2 lg:items-center lg:pb-24 lg:pt-14">
          <div>
            <p className="inline-flex items-center rounded-full border border-teal-200 bg-white px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-[#0D9488]">
              Admissions made simple
            </p>
            <h1 className="mt-5 text-4xl font-extrabold leading-tight tracking-tight text-[#134E4A] sm:text-5xl">
              Your registration journey,
              <span className="block text-[#0D9488]">all in one place.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-slate-600 sm:text-lg">
              Apply, upload documents, track review decisions, and complete payment through a clear and secure registration experience.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link to="/login">
                <Button className="px-6">Get started</Button>
              </Link>
              <a
                href="#how-it-works"
                className="inline-flex items-center px-2 py-2 text-sm font-semibold text-[#134E4A] underline-offset-4 hover:underline"
              >
                See how it works
              </a>
            </div>
            <div className="mt-10 flex flex-wrap gap-6 text-sm text-slate-600">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#0D9488]" />
                Secure sign-in
              </div>
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#0D9488]" />
                Real-time status updates
              </div>
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#0D9488]" />
                Document uploads
              </div>
            </div>
          </div>

          <div className="relative">
            <div className="absolute -inset-4 rounded-[2rem] bg-gradient-to-br from-teal-100/80 via-white to-emerald-50 blur-2xl" />
            <div className="relative rounded-[2rem] border border-teal-100 bg-white p-6 shadow-[0_20px_60px_rgba(19,78,74,0.10)] sm:p-8">
              <div className="flex items-center justify-between border-b border-teal-100 pb-4">
                <div>
                  <p className="m-0 text-sm font-semibold text-[#134E4A]">Application overview</p>
                  <p className="m-0 mt-1 text-xs text-slate-500">Everything you need, at a glance</p>
                </div>
                <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-[#0D9488]">
                  In progress
                </span>
              </div>
              <div className="mt-5 space-y-4">
                {[
                  { label: 'Application submitted', done: true },
                  { label: 'Documents uploaded', done: true },
                  { label: 'Registrar review', done: false, active: true },
                  { label: 'Registration payment', done: false },
                ].map((item) => (
                  <div key={item.label} className="flex items-center gap-3">
                    <span
                      className={[
                        'flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold',
                        item.done
                          ? 'bg-[#0D9488] text-white'
                          : item.active
                            ? 'border-2 border-[#0D9488] bg-white text-[#0D9488]'
                            : 'border border-slate-200 bg-slate-50 text-slate-400',
                      ].join(' ')}
                    >
                      {item.done ? '✓' : '•'}
                    </span>
                    <span className={item.done || item.active ? 'text-sm font-medium text-[#1F2937]' : 'text-sm text-slate-400'}>
                      {item.label}
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-[#F0FDFA] p-3">
                  <p className="m-0 text-xs text-slate-500">Applications</p>
                  <p className="m-0 mt-1 text-lg font-bold text-[#134E4A]">1</p>
                </div>
                <div className="rounded-xl bg-[#F0FDFA] p-3">
                  <p className="m-0 text-xs text-slate-500">Documents</p>
                  <p className="m-0 mt-1 text-lg font-bold text-[#134E4A]">3</p>
                </div>
                <div className="rounded-xl bg-[#F0FDFA] p-3">
                  <p className="m-0 text-xs text-slate-500">Status</p>
                  <p className="m-0 mt-1 text-sm font-bold text-[#0D9488]">On track</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="border-y border-teal-100/80 bg-white/70">
          <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
            <div className="max-w-2xl">
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#0D9488]">Why students choose it</p>
              <h2 className="mt-3 text-3xl font-bold tracking-tight text-[#134E4A]">Built for a smooth registration experience.</h2>
            </div>
            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {features.map((feature) => (
                <div key={feature.title} className="rounded-2xl border border-teal-100 bg-white p-6 shadow-sm">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#F0FDFA] text-[#0D9488]">
                    {feature.icon}
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-[#1F2937]">{feature.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600">{feature.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="how-it-works" className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
          <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-start">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#0D9488]">How it works</p>
              <h2 className="mt-3 text-3xl font-bold tracking-tight text-[#134E4A]">Three simple steps to get registered.</h2>
              <p className="mt-4 max-w-md text-sm leading-6 text-slate-600">
                UniFlow guides students and registrars through every stage, from application to final confirmation.
              </p>
            </div>
            <div className="space-y-4">
              {steps.map((step) => (
                <div key={step.number} className="flex gap-4 rounded-2xl border border-teal-100 bg-white p-5">
                  <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-[#134E4A] text-sm font-bold text-white">
                    {step.number}
                  </span>
                  <div>
                    <h3 className="m-0 text-base font-semibold text-[#1F2937]">{step.title}</h3>
                    <p className="mt-1 text-sm leading-6 text-slate-600">{step.text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="px-4 pb-16 sm:px-6 sm:pb-20">
          <div className="mx-auto flex w-full max-w-6xl flex-col items-start justify-between gap-6 rounded-[2rem] bg-[#134E4A] px-6 py-8 text-white sm:flex-row sm:items-center sm:px-8 sm:py-10">
            <div>
              <h2 className="m-0 text-2xl font-bold tracking-tight">Ready to begin?</h2>
              <p className="mt-2 text-sm text-teal-100">Sign in to manage your application or review student submissions.</p>
            </div>
            <Link to="/login">
              <Button className="bg-white !text-[#134E4A] hover:bg-teal-50">Sign in to UniFlow</Button>
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-teal-100/80 px-4 py-6 sm:px-6">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p className="m-0">UniFlow · Student Registration &amp; Approval System</p>
          <p className="m-0">Secure. Simple. Transparent.</p>
        </div>
      </footer>
    </div>
  );
}

