"use client";

import { Activity, Target, Users, Workflow } from "lucide-react";
import { useEffect, useState } from "react";
import { BarChart, DonutChart, TrendChart } from "../../../components/analytics/Charts.js";
import { StatCard } from "../../../components/StatCard.js";
import { PageLoader } from "../../../components/ui/PageLoader.js";
import { api } from "../../../lib/api.js";
import { ErrorState } from "../../../components/ui/ErrorState.js";

function agentLabel(name) {
  return String(name || "Unknown").replaceAll("_", " ");
}

export default function AnalyticsPage() {
  const [analytics, setAnalytics] = useState(null);
  const [error, setError] = useState("");

  async function load() {
    setError("");
    try {
      setAnalytics(await api("/analytics"));
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  if (!analytics && !error) return <PageLoader label="Loading analytics..." />;
  if (error) return <ErrorState error={error} onRetry={load} title="Unable to load hiring analytics" />;

  const agentData = analytics.agent_execution_metrics.map((item) => ({ label: agentLabel(item.agent_name), value: item.count }));
  const failedExecutions = analytics.agent_execution_metrics.reduce((sum, item) => sum + item.failed, 0);

  return (
    <section className="space-y-6">
      <div className="rounded-xl border border-teal-100 bg-gradient-to-r from-white via-teal-50 to-indigo-50 p-5 shadow-sm sm:p-6">
        <p className="text-sm font-semibold text-teal-700">Recruiter intelligence</p>
        <div className="mt-1 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div><h1 className="text-2xl font-bold text-slate-950 sm:text-3xl">Hiring analytics</h1><p className="mt-1 text-sm text-slate-600">Track pipeline health, candidate movement, and workflow performance.</p></div>
          <span className="w-fit rounded-full bg-white px-3 py-1 text-xs font-semibold text-indigo-700 shadow-sm">Live database data</span>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Candidates" value={analytics.candidate_count} icon={Users} />
        <StatCard label="Workflows" value={analytics.workflow_count} icon={Workflow} />
        <StatCard label="Shortlist rate" value={`${analytics.shortlist_rate}%`} icon={Target} />
        <StatCard label="Average match score" value={`${analytics.average_match_score}%`} icon={Activity} />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-5"><h2 className="font-semibold text-slate-950">Candidate pipeline</h2><p className="text-sm text-slate-500">Where applicants currently stand.</p></div><DonutChart data={analytics.candidate_status_distribution} centerLabel="candidates" /></article>
        <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-5"><h2 className="font-semibold text-slate-950">Workflow health</h2><p className="text-sm text-slate-500">Completion rate: {analytics.workflow_completion_rate}%</p></div><DonutChart data={analytics.workflow_status_distribution} centerLabel="workflows" /></article>
        <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-5"><h2 className="font-semibold text-slate-950">New applications</h2><p className="text-sm text-slate-500">Application volume over the last 7 days.</p></div><TrendChart data={analytics.applications_by_day} /></article>
        <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-5 flex items-start justify-between gap-3"><div><h2 className="font-semibold text-slate-950">Agent execution volume</h2><p className="text-sm text-slate-500">Runs recorded for each workflow agent.</p></div><span className="rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700">{failedExecutions} failed</span></div><BarChart data={agentData} valueLabel="runs" /></article>
      </div>
    </section>
  );
}
