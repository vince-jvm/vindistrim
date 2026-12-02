import React, { useState } from 'react';
import { IMAGES, ROLES, EVENTS, PLANS, Role } from '@vindi-edu/lib/data';
import SocialFeedPanel from './SocialFeedPanel';
import {
  Sparkles, GraduationCap, Calendar, MessageSquare, DollarSign, Tv, BookOpen,
  Heart, MessageCircle, Share2, Check, ArrowRight, Brain, ShieldCheck,
  Home, Compass, LogIn, Rocket, ArrowLeft
} from 'lucide-react';

const FEATURES = [
  { i: Brain, t: 'AI Teaching Assistant', d: 'Generate tests, homework, lesson plans & marking schemes in seconds.' },
  { i: Calendar, t: 'Smart Attendance', d: 'One-click daily register with automatic parent notifications.' },
  { i: MessageSquare, t: 'Unified Messaging', d: 'School, teachers, students & parents — all connected.' },
  { i: DollarSign, t: 'School Fees Portal', d: 'Invoices, receipts & payments via Mobile Money, card & VindiPay.' },
  { i: Tv, t: 'VindiStream Channel', d: 'Live stream graduations, sports days & assemblies to parents.' },
  { i: BookOpen, t: 'Digital Library', d: 'Books, past papers, notes, videos & audio lessons in one place.' },
];

export default function Landing({ onEnter, onSignIn, embedded = false }: {
  onEnter: (r: Role) => void;
  onSignIn: () => void;
  embedded?: boolean;
}) {
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [sms, setSms] = useState(true);
  const [subscribed, setSubscribed] = useState(false);
  const [likes, setLikes] = useState<Record<number, boolean>>({});

  const subscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    try {
      await fetch('https://famous.ai/api/crm/6a2932995ad494037450c66d/subscribe', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, phone: phone || undefined, sms_opt_in: sms === true, source: 'footer-signup', tags: ['newsletter', 'school'] }),
      });
    } catch {}
    setSubscribed(true);
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-white">
      {!embedded && <nav className="absolute top-0 inset-x-0 z-30">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20 backdrop-blur"><GraduationCap className="h-5 w-5 text-white" /></div>
            <span className="text-lg font-bold text-white">Vindi-Edu</span>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2 sm:gap-3">
            <button onClick={() => { window.location.href = '/'; }} className="rounded-lg p-2.5 text-white transition hover:bg-white/15 sm:px-4 sm:py-2" aria-label="Back to VindiStream" title="Back to VindiStream">
              <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
            </button>
            <button onClick={() => document.getElementById('vindiSocial')?.scrollIntoView({ behavior: 'smooth' })} className="rounded-lg p-2.5 text-white transition hover:bg-white/15 sm:px-4 sm:py-2" aria-label="Open VindiSocial">
              <Compass className="h-4 w-4 sm:h-5 sm:w-5" />
            </button>
            <button onClick={onSignIn} className="rounded-lg p-2.5 text-white transition hover:bg-white/15 sm:px-4 sm:py-2" aria-label="Sign in">
              <LogIn className="h-4 w-4 sm:h-5 sm:w-5" />
            </button>
            <button onClick={onSignIn} className="flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-2 text-sm font-semibold text-blue-700 transition hover:bg-blue-50 sm:px-4" aria-label="Get started">
              <Rocket className="h-4 w-4" />
              <span className="hidden sm:inline">Get Started</span>
            </button>
          </div>
        </div>
      </nav>}

      {/* Hero */}
      <section className="relative flex min-h-[100svh] items-center overflow-hidden">
        <img src={IMAGES.hero} alt="hero" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-r from-blue-900/90 via-blue-800/80 to-emerald-700/70" />
        <div className="relative mx-auto flex w-full max-w-7xl flex-col justify-center px-4 py-20 sm:px-6 sm:py-24 lg:px-8 lg:py-28">
          <span className="mb-4 inline-flex w-fit items-center gap-2 rounded-full bg-white/15 px-3 py-1.5 text-sm font-medium text-white backdrop-blur sm:mb-6 sm:px-4">
            <Sparkles className="h-4 w-4" /> AI-Powered · Works with VindiStream & VindiPay
          </span>
          <h1 className="max-w-3xl text-3xl font-extrabold leading-tight text-white sm:text-4xl lg:text-5xl xl:text-6xl" style={{ fontFamily: 'Poppins, sans-serif' }}>
            Transform Education with AI-Powered School Management
          </h1>
          <p className="mt-4 max-w-2xl text-base text-white/85 sm:mt-6 sm:text-lg">
            Vindi-Edu is the all-in-one cloud platform for African schools — manage administration, teaching, communication, fees and digital content from one place.
          </p>
          <div className="mt-6 flex flex-wrap gap-3 sm:mt-8 sm:gap-4">
            <button onClick={() => onEnter('admin')} className="flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-blue-700 shadow-lg transition hover:bg-blue-50 sm:px-6 sm:py-3.5">
              Register Your School <ArrowRight className="h-5 w-5" />
            </button>
            <button onClick={() => document.getElementById('roles')?.scrollIntoView({ behavior: 'smooth' })} className="rounded-xl border border-white/30 bg-white/15 px-5 py-3 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/25 sm:px-6 sm:py-3.5">
              Explore Portals
            </button>
          </div>
          <div className="mt-8 flex flex-wrap gap-6 text-white sm:mt-10">
            {[['142+', 'Schools'], ['68k+', 'Students'], ['24k+', 'AI generations/day']].map(([v, l]) => (
              <div key={l}><p className="text-2xl font-bold sm:text-3xl">{v}</p><p className="text-sm text-white/70">{l}</p></div>
            ))}
          </div>
          <div className="mt-6 rounded-2xl border border-white/20 bg-white/10 p-4 backdrop-blur sm:hidden">
            <p className="text-sm font-semibold text-white">Built for schools, teachers, students and parents.</p>
            <p className="mt-1 text-sm text-white/80">Tap sign in to enter the live portal experience.</p>
          </div>
        </div>
      </section>

      {/* Roles */}
      <section id="roles" className="mx-auto hidden max-w-7xl px-4 py-10 sm:px-6 md:block md:py-14 lg:px-8 lg:py-16">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold text-gray-900" style={{ fontFamily: 'Poppins, sans-serif' }}>Five Powerful Portals, One Platform</h2>
          <p className="text-gray-500 mt-3">Sign up and choose your role to access the right portal instantly.</p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {ROLES.map((r) => (
            <button key={r.id} onClick={() => onEnter(r.id)} className="text-left bg-white rounded-2xl border border-gray-200 p-6 hover:shadow-xl hover:-translate-y-1 transition group">
              <div className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${r.color} flex items-center justify-center mb-4`}>
                <GraduationCap className="w-7 h-7 text-white" />
              </div>
              <h3 className="text-lg font-bold text-gray-900">{r.name}</h3>
              <p className="text-gray-500 text-sm mt-2">{r.desc}</p>
              <span className="inline-flex items-center gap-1 text-blue-600 font-medium text-sm mt-4 group-hover:gap-2 transition-all">
                Open portal <ArrowRight className="w-4 h-4" />
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Features */}
      <section className="hidden bg-gray-50 py-10 sm:py-14 md:block lg:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-gray-900" style={{ fontFamily: 'Poppins, sans-serif' }}>Everything Your School Needs</h2>
            <p className="text-gray-500 mt-3">From smart attendance to AI-generated exams and live streaming.</p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map((f) => (
              <div key={f.t} className="bg-white rounded-2xl p-6 border border-gray-100 hover:shadow-md transition">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-600 to-emerald-500 flex items-center justify-center mb-4">
                  <f.i className="w-6 h-6 text-white" />
                </div>
                <h3 className="font-bold text-gray-900">{f.t}</h3>
                <p className="text-gray-500 text-sm mt-2">{f.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Events feed */}
      <section id="vindiSocial" className="mx-auto hidden max-w-7xl px-4 py-10 sm:px-6 md:block lg:px-8 lg:py-16">
        <div className="text-center mb-10">
          <h2 className="text-3xl font-bold text-gray-900" style={{ fontFamily: 'Poppins, sans-serif' }}>School Events & VindiStream</h2>
          <p className="text-gray-500 mt-3">A social-style school wall for events, galleries, live moments and community posts.</p>
        </div>

        <div className="grid lg:grid-cols-[1.1fr_0.9fr] gap-6 items-start">
          <div className="space-y-4">
            <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between gap-3 mb-4">
                <div>
                  <h3 className="font-semibold text-gray-900">Featured school moments</h3>
                  <p className="text-sm text-gray-500">Upcoming events, celebrations and shared highlights.</p>
                </div>
                <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-700">Live now</span>
              </div>
              <div className="grid md:grid-cols-2 gap-4">
                {EVENTS.map((ev, i) => (
                  <div key={i} className="overflow-hidden rounded-2xl border border-gray-200 bg-gray-50 hover:shadow-md transition">
                    <img src={ev.img} alt={ev.title} className="h-32 w-full object-cover" />
                    <div className="p-4">
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <h4 className="font-semibold text-gray-900 text-sm">{ev.title}</h4>
                        <span className="text-xs text-gray-400">{ev.date}</span>
                      </div>
                      <p className="text-sm text-gray-500">{ev.desc}</p>
                      <div className="mt-3 flex items-center gap-4 text-sm text-gray-500">
                        <button onClick={() => setLikes((p) => ({ ...p, [i]: !p[i] }))} className={`flex items-center gap-1.5 ${likes[i] ? 'text-rose-500' : 'hover:text-rose-500'}`}>
                          <Heart className={`w-4 h-4 ${likes[i] ? 'fill-rose-500' : ''}`} /> {ev.likes + (likes[i] ? 1 : 0)}
                        </button>
                        <span className="flex items-center gap-1.5"><MessageCircle className="w-4 h-4" /> {ev.comments}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <SocialFeedPanel />
        </div>
      </section>

      {/* Pricing */}
      <section className="hidden bg-gray-50 py-10 sm:py-14 md:block lg:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-gray-900" style={{ fontFamily: 'Poppins, sans-serif' }}>Simple Plans for Every School</h2>
            <p className="text-gray-500 mt-3">Scale from basic management to a complete digital ecosystem.</p>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {PLANS.map((p) => (
              <div key={p.name} className={`bg-white rounded-2xl p-6 border ${p.color} relative`}>
                {p.popular && <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-blue-600 text-white text-xs px-3 py-1 rounded-full font-semibold">MOST POPULAR</span>}
                <h3 className="font-bold text-xl text-gray-900">{p.name}</h3>
                <p className="mt-2"><span className="text-3xl font-extrabold text-gray-900">{p.price}</span><span className="text-gray-400">{p.period}</span></p>
                <ul className="mt-5 space-y-2.5">
                  {p.features.map((f) => (
                    <li key={f} className="flex items-center gap-2 text-sm text-gray-600"><Check className="w-4 h-4 text-emerald-500" /> {f}</li>
                  ))}
                </ul>
                <button onClick={() => onEnter('admin')} className={`w-full mt-6 py-3 rounded-xl font-semibold ${p.popular ? 'bg-blue-600 text-white hover:bg-blue-700' : 'bg-gray-100 text-gray-800 hover:bg-gray-200'} transition`}>Get Started</button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer + newsletter */}
      <footer className="hidden bg-gray-900 text-gray-300 pt-12 pb-8 md:block">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid md:grid-cols-4 gap-10 pb-10 border-b border-gray-800">
            <div>
              <div className="flex items-center gap-2 mb-4">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-emerald-500 flex items-center justify-center"><GraduationCap className="w-6 h-6 text-white" /></div>
                <span className="text-white font-bold text-xl">Vindi-Edu</span>
              </div>
              <p className="text-sm text-gray-400">All-in-one education technology for schools across Africa. Powered by VindiStream & VindiPay.</p>
              <div className="flex items-center gap-2 mt-4 text-emerald-400 text-sm"><ShieldCheck className="w-4 h-4" /> Secure & cloud-based</div>
            </div>
            <div>
              <h4 className="text-white font-semibold mb-3">Platform</h4>
              <ul className="space-y-2 text-sm">
                {['School Admin', 'Teacher Portal', 'Student Portal', 'Parent Portal'].map((x) => <li key={x}><a className="hover:text-white cursor-pointer">{x}</a></li>)}
              </ul>
            </div>
            <div>
              <h4 className="text-white font-semibold mb-3">Modules</h4>
              <ul className="space-y-2 text-sm">
                {['AI Assistant', 'Attendance', 'School Fees', 'VindiStream', 'Marketplace'].map((x) => <li key={x}><a className="hover:text-white cursor-pointer">{x}</a></li>)}
              </ul>
            </div>
            <div>
              <h4 className="text-white font-semibold mb-3">Get School Updates</h4>
              {subscribed ? (
                <div className="bg-emerald-900/40 border border-emerald-700 rounded-xl p-4 text-emerald-300 text-sm">Thanks! You're subscribed.</div>
              ) : (
                <form onSubmit={subscribe} className="space-y-2">
                  <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address" className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white" />
                  <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone number (optional)" className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white" />
                  <label className="flex items-start gap-2 text-xs text-gray-400">
                    <input type="checkbox" checked={sms} onChange={(e) => setSms(e.target.checked)} className="mt-0.5" />
                    <span>Text me updates. Msg & data rates may apply. Reply STOP to unsubscribe.</span>
                  </label>
                  <button type="submit" className="w-full bg-gradient-to-r from-blue-600 to-emerald-500 text-white py-2.5 rounded-lg font-semibold text-sm">Subscribe</button>
                </form>
              )}
            </div>
          </div>
          <p className="text-center text-gray-500 text-sm mt-8">© 2026 Vindi-Edu · Part of the Vindi digital ecosystem. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
