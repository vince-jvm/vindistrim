import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

interface DashboardWelcomeProps {
  role: string;
  name: string;
  subtitle: string;
  icon: LucideIcon;
  action?: ReactNode;
}

export default function DashboardWelcome({ role, name, subtitle, icon: Icon, action }: DashboardWelcomeProps) {
  return (
    <section className="vindi-edu-dashboard-hero" aria-label={`${role} welcome`}>
      <div className="vindi-edu-dashboard-hero-copy">
        <p className="vindi-edu-dashboard-hero-eyebrow">VindiEdu · {role} portal</p>
        <h1>Welcome Back, <span>{name}!</span></h1>
        <p className="vindi-edu-dashboard-hero-subtitle">{subtitle}</p>
        <span className="vindi-edu-dashboard-hero-accent" />
        {action && <div className="vindi-edu-dashboard-hero-action">{action}</div>}
      </div>
      <div className="vindi-edu-dashboard-hero-art" aria-hidden="true">
        <div className="vindi-edu-dashboard-hero-orbit" />
        <Icon className="vindi-edu-dashboard-hero-icon" strokeWidth={1.4} />
      </div>
    </section>
  );
}
