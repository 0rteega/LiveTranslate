import Link from 'next/link';
import { Languages, Mic, QrCode, Radio, Users, Headphones, ArrowRight, Smartphone, Globe, Zap } from 'lucide-react';

export default function HomePage() {
  return (
    <main className="min-h-screen bg-gradient-to-br from-[#0f0c29] via-[#302b63] to-[#24243e] text-white">
      {/* Header */}
      <header className="sticky top-0 z-50 backdrop-blur-md bg-white/5 border-b border-white/10">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center">
              <Languages className="w-5 h-5 text-white" />
            </div>
            <span className="font-display text-xl font-bold tracking-tight">LiveTranslate</span>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/operator"
              className="px-4 sm:px-5 py-2.5 rounded-lg bg-white/10 hover:bg-white/20 transition-colors text-sm font-medium"
            >
              Operator Console
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6 py-16 sm:py-24 text-center">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-violet-500/20 text-violet-300 text-sm mb-8">
          <Radio className="w-4 h-4" />
          Real-time Conference Translation
        </div>
        <h1 className="font-display text-4xl sm:text-5xl md:text-7xl font-bold tracking-tight mb-6 bg-gradient-to-r from-white via-violet-200 to-indigo-300 bg-clip-text text-transparent">
          Break Language
          <br className="hidden sm:block" />
          Barriers
        </h1>
        <p className="text-base sm:text-lg md:text-xl text-white/70 max-w-2xl mx-auto mb-10 sm:mb-12">
          Deliver live conference translations to every attendee in their preferred language.
          Real-time audio and text, powered by AI.
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <Link
            href="/admin"
            className="inline-flex items-center justify-center gap-2 px-8 py-4 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 transition-all text-white font-semibold text-lg shadow-lg shadow-violet-500/25 hover:shadow-violet-500/40"
          >
            <Mic className="w-5 h-5" />
            Start a Session
          </Link>
        </div>
      </section>

      {/* How it Works */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6 pb-16 sm:pb-24">
        <h2 className="font-display text-2xl sm:text-3xl font-bold text-center mb-3">How It Works</h2>
        <p className="text-white/50 text-center mb-10 sm:mb-14 max-w-lg mx-auto">Three simple steps to bridge every language gap at your event.</p>
        <div className="grid md:grid-cols-3 gap-6 sm:gap-8">
          {[
            {
              step: '1',
              icon: Mic,
              title: 'Capture Speech',
              description: 'The admin starts a session and records the presenter\'s speech through any browser — no special hardware needed.',
            },
            {
              step: '2',
              icon: Globe,
              title: 'AI Translates',
              description: 'Advanced AI transcribes the speech, translates it into 8 languages simultaneously, and generates natural-sounding audio.',
            },
            {
              step: '3',
              icon: Smartphone,
              title: 'Attendees Listen',
              description: 'Attendees scan a QR code, choose their language, and receive live text and audio translation on their phone.',
            },
          ].map((item, i) => (
            <div key={i} className="relative">
              <div className="flex flex-col items-center text-center">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-violet-500/20 to-indigo-500/20 border border-violet-500/20 flex items-center justify-center mb-5">
                  <item.icon className="w-7 h-7 text-violet-400" />
                </div>
                <div className="text-xs font-semibold text-violet-400 mb-2 uppercase tracking-wider">Step {item.step}</div>
                <h3 className="font-display text-lg font-semibold mb-2">{item.title}</h3>
                <p className="text-white/50 text-sm leading-relaxed max-w-xs">{item.description}</p>
              </div>
              {i < 2 && (
                <div className="hidden md:flex absolute top-8 -right-4 w-8 items-center justify-center text-white/20">
                  <ArrowRight className="w-5 h-5" />
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Features */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6 pb-16 sm:pb-24">
        <h2 className="font-display text-2xl sm:text-3xl font-bold text-center mb-3">Features</h2>
        <p className="text-white/50 text-center mb-10 sm:mb-14 max-w-lg mx-auto">Everything you need for seamless multilingual conferences.</p>
        <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-4 sm:gap-6">
          {[
            {
              icon: Mic,
              title: 'Live Audio Capture',
              description: 'Capture presenter speech in real-time through the browser microphone with instant processing.',
            },
            {
              icon: Languages,
              title: '8 Languages',
              description: 'Simultaneous translation to English, Spanish, French, German, Italian, Dutch, Portuguese (BR & PT).',
            },
            {
              icon: Headphones,
              title: 'AI Voice & Text',
              description: 'Neural AI voice synthesis delivers natural-sounding audio alongside live text subtitles.',
            },
            {
              icon: QrCode,
              title: 'QR Code Access',
              description: 'Generate a QR code for instant attendee access. No app download required.',
            },
            {
              icon: Users,
              title: 'Unlimited Attendees',
              description: 'Multiple attendees can connect simultaneously, each choosing their own language.',
            },
            {
              icon: Zap,
              title: 'Low Latency',
              description: 'Server-sent events ensure translations arrive in seconds as the presenter speaks.',
            },
          ].map((feature: any, i: number) => (
            <div
              key={i}
              className="group p-5 sm:p-6 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 hover:border-violet-500/30 transition-all duration-300"
            >
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-violet-500/20 to-indigo-500/20 flex items-center justify-center mb-4 group-hover:from-violet-500/30 group-hover:to-indigo-500/30 transition-colors">
                <feature.icon className="w-6 h-6 text-violet-400" />
              </div>
              <h3 className="font-display text-lg font-semibold mb-2">{feature?.title}</h3>
              <p className="text-white/60 text-sm leading-relaxed">{feature?.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/10 py-8">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 text-center text-white/40 text-sm">
          LiveTranslate — AI-powered conference translation
        </div>
      </footer>
    </main>
  );
}