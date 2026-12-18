import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Copy,
  Loader2,
  MapPin,
  Navigation,
  Sparkles,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { getGroupSummary } from '../data/presets.ts';
import { loadSharedPlan } from '../lib/supabaseStore.ts';
import type { PlanDay, SharedPlanRecord } from '../types/concierge.ts';
import { Badge } from './ui/badge.tsx';
import { Button } from './ui/button.tsx';

interface SharedPlanViewProps {
  shareId: string;
}

const DAYS: PlanDay[] = ['Saturday', 'Sunday'];

export function buildGoogleMapsRouteUrl(
  items: Array<{ title: string }>,
  neighborhood: string
): string | null {
  if (items.length < 2) return null;
  const suffix = neighborhood.trim() ? `, ${neighborhood.trim()}` : '';
  const encodeStop = (title: string) => encodeURIComponent(`${title}${suffix}`);
  const origin = encodeStop(items[0].title);
  const destination = encodeStop(items[items.length - 1].title);
  const waypoints = items
    .slice(1, -1)
    .slice(0, 8)
    .map((item) => encodeStop(item.title))
    .join('|');

  const params = new URLSearchParams({
    api: '1',
    travelmode: 'walking',
  });
  let url = `https://www.google.com/maps/dir/?${params.toString()}&origin=${origin}&destination=${destination}`;
  if (waypoints) {
    url += `&waypoints=${waypoints}`;
  }
  return url;
}

export function SharedPlanView({ shareId }: SharedPlanViewProps) {
  const [plan, setPlan] = useState<SharedPlanRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    loadSharedPlan(shareId)
      .then((data) => {
        if (active) setPlan(data);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [shareId]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      toast.success('Plan link copied');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Could not copy link');
    }
  };

  const handleClonePlan = () => {
    if (!plan) return;
    try {
      window.sessionStorage.setItem(
        'quarter_cloned_plan_v1',
        JSON.stringify({
          neighborhood: plan.neighborhood,
          budget: plan.budget,
          groupSize: plan.groupSize,
          items: plan.items,
        })
      );
    } catch {
      // Ignore storage errors
    }
    window.location.href = '/';
  };

  if (loading) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-background text-muted-foreground">
        <div className="flex items-center gap-2 text-sm">
          <Loader2 className="w-4 h-4 animate-spin text-[#9A3412] dark:text-[#FDBA74]" aria-hidden="true" />
          <span>Loading shared weekend plan…</span>
        </div>
      </div>
    );
  }

  if (!plan) {
    return (
      <div className="min-h-dvh flex items-center justify-center p-6 bg-background text-foreground">
        <div className="max-w-md w-full bg-card border border-border rounded-2xl p-6 text-center space-y-4">
          <h1 className="font-display text-xl font-medium">Shared plan not found</h1>
          <p className="text-sm text-muted-foreground">
            This weekend plan link may have been removed or is invalid.
          </p>
          <Button type="button" onClick={() => (window.location.href = '/')}>
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Open Quarter</span>
          </Button>
        </div>
      </div>
    );
  }

  const routeUrl = buildGoogleMapsRouteUrl(plan.items, plan.neighborhood);

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="sticky top-0 z-20 bg-card/90 backdrop-blur-md border-b border-border">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <a
            href="/"
            className="font-display text-lg font-medium tracking-tight text-foreground"
          >
            Quarter
          </a>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => void handleCopyLink()}>
              {copied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
              <span>{copied ? 'Copied' : 'Copy link'}</span>
            </Button>
            <Button type="button" size="sm" onClick={handleClonePlan}>
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Clone to Quarter</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <section className="bg-card border border-border rounded-2xl p-6 sm:p-8 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="accent">Shared Weekend Plan</Badge>
            <Badge variant="secondary">{plan.budget}</Badge>
            <Badge variant="secondary">{getGroupSummary(plan.groupSize)}</Badge>
          </div>

          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-medium tracking-tight">
              {plan.title}
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#9A3412] dark:text-[#FDBA74]" aria-hidden="true" />
              <span>
                {plan.neighborhood || 'Local neighborhood'} · Curated by {plan.authorName}
              </span>
            </p>
          </div>

          {routeUrl && (
            <div className="pt-1">
              <a
                href={routeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-medium bg-primary text-primary-foreground hover:bg-[#7C2D12] dark:hover:bg-[#EA580C] transition-colors"
              >
                <Navigation className="w-4 h-4" aria-hidden="true" />
                <span>Open Full Route in Google Maps</span>
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </div>
          )}
        </section>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {DAYS.map((day) => {
            const dayStops = plan.items.filter((i) => i.day === day);
            return (
              <section
                key={day}
                className="bg-card border border-border rounded-2xl p-5 space-y-4 shadow-xs"
              >
                <div className="flex items-center justify-between border-b border-border pb-3">
                  <h2 className="font-display text-lg font-medium">{day}</h2>
                  <Badge variant="outline" className="font-mono tabular-nums">
                    {dayStops.length} {dayStops.length === 1 ? 'stop' : 'stops'}
                  </Badge>
                </div>

                {dayStops.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-4">
                    No stops planned for {day}.
                  </p>
                ) : (
                  <ol className="divide-y divide-border">
                    {dayStops.map((stop, idx) => (
                      <li key={stop.id} className="py-3.5 first:pt-0 last:pb-0 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="text-[11px] font-mono uppercase tracking-wider text-[#9A3412] dark:text-[#FDBA74]">
                              {String(idx + 1).padStart(2, '0')} · {stop.slot}
                            </span>
                            <h3 className="text-sm font-medium text-foreground mt-0.5">
                              {stop.title}
                            </h3>
                          </div>
                          <a
                            href={stop.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#9A3412] dark:text-[#FDBA74] hover:underline shrink-0"
                          >
                            <span>Maps</span>
                            <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                          </a>
                        </div>
                        {stop.note && (
                          <p className="text-xs text-muted-foreground leading-relaxed">
                            {stop.note}
                          </p>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            );
          })}
        </div>
      </main>
    </div>
  );
}
