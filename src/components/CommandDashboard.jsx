import React, { useEffect, useMemo, useState } from 'react';
import { getApiAuthHeaders } from '../firebase';
import {
  AlertTriangle, ArrowRight, Award, Bell, Building2, Calendar,
  CheckCircle, ChevronRight, Clock, Flame, GraduationCap, Loader2,
  Mail, Minus, PieChart, Plus, Send, Sparkles, Target, TrendingUp, User, X, Square, CheckSquare
} from 'lucide-react';
import {
  getDeadlineReminderInfo,
  isScholarshipClosed,
  normalizeScholarshipStatus,
  parseScholarshipDeadline,
} from '../utils/scholarships';

const GOALS_STORAGE_KEY = 'scholarbridge_momentum_goals_v1';

const DEFAULT_GOALS = {
  profGoal: 10,
  scholarshipGoal: 5,
  uniGoal: 8,
};

function loadSavedGoals() {
  try {
    const raw = localStorage.getItem(GOALS_STORAGE_KEY);
    if (!raw) return DEFAULT_GOALS;
    const parsed = JSON.parse(raw);
    return {
      profGoal: Math.max(1, Math.min(50, Number(parsed?.profGoal) || DEFAULT_GOALS.profGoal)),
      scholarshipGoal: Math.max(1, Math.min(30, Number(parsed?.scholarshipGoal) || DEFAULT_GOALS.scholarshipGoal)),
      uniGoal: Math.max(1, Math.min(30, Number(parsed?.uniGoal) || DEFAULT_GOALS.uniGoal)),
    };
  } catch {
    return DEFAULT_GOALS;
  }
}

export default function CommandDashboard({
  professors = [],
  targetUniversities = [],
  scholarships = [],
  scholarshipDiscoveryState = null,
  vaultProfile = {},
  missingVaultCount = 0,
  missingScholarshipCount = 0,
  nowTs,
  isNeedsFollowUp,
  momentumStats = { streakDays: 0, actionsToday: 0, totalActions: 0 },
  onOpenScholarships,
  onOpenOutreach,
  onOpenUniversities,
  onOpenVault,
  onSelectProf,
  onUpdateScholarshipField,
}) {
  const [goals, setGoals] = useState(loadSavedGoals);
  const [showOngoingTasks, setShowOngoingTasks] = useState(false);
  const [catalogStats, setCatalogStats] = useState({
    loading: true,
    totalMatched: 0,
    strongCount: 0,
    moiCount: 0,
    emjmCount: 0,
  });

  useEffect(() => {
    try {
      localStorage.setItem(GOALS_STORAGE_KEY, JSON.stringify(goals));
    } catch {
      // ignore storage quota errors
    }
  }, [goals]);

  const profileKey = useMemo(() => JSON.stringify({
    nationality: vaultProfile?.nationality || '',
    cgpa: vaultProfile?.cgpa || '',
    englishTestType: vaultProfile?.englishTestType || '',
    academicDiscipline: vaultProfile?.academicDiscipline || '',
    targetDegree: vaultProfile?.targetDegree || '',
    preferredDestinations: vaultProfile?.preferredDestinations || '',
    ongoingResearch: vaultProfile?.ongoingResearch || '',
    cvHead: String(vaultProfile?.cvSummary || '').slice(0, 300),
  }), [vaultProfile]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const headers = await getApiAuthHeaders();
        const res = await fetch('/api/generate', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            action: 'program_catalog',
            umbrellaKey: 'all',
            moiFilter: 'all',
            query: '',
            profile: JSON.parse(profileKey),
          }),
        });
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setCatalogStats((prev) => ({ ...prev, loading: false }));
          return;
        }
        const programs = Array.isArray(data.programs) ? data.programs : [];
        setCatalogStats({
          loading: false,
          totalMatched: programs.length,
          strongCount: programs.filter((p) => p.matchPercentage >= 82).length,
          moiCount: programs.filter((p) => p.moiStatus === 'moi_accepted').length,
          emjmCount: programs.filter((p) => p.umbrellaKey === 'erasmus_emjm').length,
        });
      } catch {
        if (!cancelled) {
          setCatalogStats((prev) => ({ ...prev, loading: false }));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [profileKey]);

  const adjustGoal = (key, delta, min = 1, max = 50) => {
    setGoals((prev) => ({
      ...prev,
      [key]: Math.max(min, Math.min(max, (prev[key] || 1) + delta)),
    }));
  };

  // --- Core Metrics ---
  const totalLeads = professors.length;
  const unemailedProfs = useMemo(
    () =>
      professors
        .filter((p) => ['Lead', 'Draft Ready'].includes(p.statusPhase || 'Lead'))
        .sort((a, b) => (Number(b.matchScore) || 0) - (Number(a.matchScore) || 0)),
    [professors]
  );
  const contacted = professors.filter((p) =>
    ['Contacted', 'Follow-up 1', 'Replied', 'Accepted', 'Rejected'].includes(p.statusPhase)
  ).length;
  const replied = professors.filter((p) => ['Replied', 'Accepted'].includes(p.statusPhase)).length;
  const followUpsList = useMemo(
    () => professors.filter((p) => isNeedsFollowUp(p)),
    [professors, isNeedsFollowUp]
  );
  const followUps = followUpsList.length;
  const awaiting = Math.max(0, contacted - replied - followUps);

  const openScholarships = useMemo(
    () => scholarships.filter((s) => !isScholarshipClosed(s, nowTs)),
    [scholarships, nowTs]
  );
  const submittedSchols = openScholarships.filter(
    (s) => normalizeScholarshipStatus(s.status) === 'Application Submitted'
  ).length;
  const inProgressSchols = openScholarships.filter((s) =>
    ['Planning to Apply', 'Preparing Documents'].includes(normalizeScholarshipStatus(s.status))
  ).length;
  const activeScholsTotal = submittedSchols + inProgressSchols;
  const savedUnsubmitted = useMemo(
    () =>
      openScholarships
        .filter((s) => !['Application Submitted', 'Accepted', 'Rejected'].includes(normalizeScholarshipStatus(s.status)))
        .map((s) => ({ sch: s, info: getDeadlineReminderInfo(s, nowTs), ts: parseScholarshipDeadline(s) ?? Number.MAX_SAFE_INTEGER }))
        .sort((a, b) => a.ts - b.ts),
    [openScholarships, nowTs]
  );

  // Unique universities the user is actively tracking / applying to
  const universityStats = useMemo(() => {
    const savedSet = new Set();
    const activeAppSet = new Set();

    for (const u of targetUniversities || []) {
      const name = String(u?.name || '').trim().toLowerCase();
      if (name) {
        savedSet.add(name);
        if (['applying', 'submitted', 'applied', 'in progress'].some((k) => String(u?.status || '').toLowerCase().includes(k))) {
          activeAppSet.add(name);
        }
      }
    }
    for (const p of professors || []) {
      const uni = String(p?.university || '').trim().toLowerCase();
      if (uni && ['Contacted', 'Follow-up 1', 'Replied', 'Accepted'].includes(p?.statusPhase)) {
        activeAppSet.add(uni);
        savedSet.add(uni);
      }
    }
    for (const s of openScholarships) {
      const status = normalizeScholarshipStatus(s.status);
      if (['Planning to Apply', 'Preparing Documents', 'Application Submitted', 'Accepted'].includes(status)) {
        const provider = String(s.provider || s.name || '').trim().toLowerCase();
        if (provider) activeAppSet.add(provider);
      }
    }
    return {
      totalTrackedUnis: savedSet.size,
      activeTargetApps: activeAppSet.size,
      targetListCount: (targetUniversities || []).length,
    };
  }, [targetUniversities, professors, openScholarships]);

  const discoveredMatchCount = Array.isArray(scholarshipDiscoveryState?.scholarships)
    ? scholarshipDiscoveryState.scholarships.filter((s) => !isScholarshipClosed(s, nowTs)).length
    : 0;
  const totalMatchedDisplay = catalogStats.totalMatched > 0 ? catalogStats.totalMatched : discoveredMatchCount;

  const urgentScholarships = useMemo(
    () =>
      openScholarships
        .map((s) => ({ sch: s, info: getDeadlineReminderInfo(s, nowTs), ts: parseScholarshipDeadline(s) ?? Number.MAX_SAFE_INTEGER }))
        .filter(({ info }) => info.type === 'urgent')
        .sort((a, b) => a.ts - b.ts),
    [openScholarships, nowTs]
  );

  const upcomingDeadlines = useMemo(
    () =>
      openScholarships
        .map((s) => ({ sch: s, info: getDeadlineReminderInfo(s, nowTs), ts: parseScholarshipDeadline(s) ?? Number.MAX_SAFE_INTEGER }))
        .filter(({ info }) => info.type !== 'terminal' && info.type !== 'closed')
        .sort((a, b) => a.ts - b.ts)
        .slice(0, 5),
    [openScholarships, nowTs]
  );

  const replyPct = contacted > 0 ? (replied / contacted) * 100 : 0;
  const followUpPct = contacted > 0 ? (followUps / contacted) * 100 : 0;
  const pieGradient = `conic-gradient(#10b981 0% ${replyPct}%, #f59e0b ${replyPct}% ${replyPct + followUpPct}%, #334155 ${replyPct + followUpPct}% 100%)`;

  // Progress percentages (Goal Gradient Effect)
  const profProgressPct = Math.min(100, Math.round((contacted / goals.profGoal) * 100));
  const scholProgressPct = Math.min(100, Math.round((activeScholsTotal / goals.scholarshipGoal) * 100));
  const uniProgressPct = Math.min(100, Math.round((universityStats.totalTrackedUnis / goals.uniGoal) * 100));
  const overallMomentumPct = Math.round((profProgressPct + scholProgressPct + uniProgressPct) / 3);

  const profileTotalChecks = 12;
  const profileCompletedChecks = Math.max(0, profileTotalChecks - missingVaultCount - missingScholarshipCount);
  const profilePowerPct = Math.round((profileCompletedChecks / profileTotalChecks) * 100);

  // Dynamic Zeigarnik "Next Best Actions" Queue
  const nextActions = useMemo(() => {
    const list = [];

    if (missingVaultCount > 0 || missingScholarshipCount > 0) {
      list.push({
        id: 'vault',
        title: 'Unlock sharper AI matching in Document Vault',
        subtitle: `${missingVaultCount + missingScholarshipCount} profile detail${missingVaultCount + missingScholarshipCount === 1 ? '' : 's'} still missing — completing unlocks accurate eligibility checks.`,
        cta: 'Finish Vault',
        tone: 'amber',
        onClick: onOpenVault,
      });
    }

    if (followUps > 0) {
      const topFollow = followUpsList[0];
      list.push({
        id: 'followup',
        title: `Follow up with ${topFollow.name} (${topFollow.university || 'Target Lab'})`,
        subtitle: `${followUps} overdue follow-up${followUps > 1 ? 's' : ''} — polite 3-line nudges often double professor reply rates.`,
        cta: 'Send Follow-Up',
        tone: 'rose',
        onClick: () => (onSelectProf ? onSelectProf(topFollow) : onOpenOutreach()),
      });
    }

    if (unemailedProfs.length > 0) {
      const topLead = unemailedProfs[0];
      list.push({
        id: 'lead',
        title: `Email ${topLead.name} (${topLead.matchScore ? `${topLead.matchScore}% match` : topLead.university})`,
        subtitle: `${unemailedProfs.length} professor lead${unemailedProfs.length > 1 ? 's are' : ' is'} sitting unsent in your CRM — draft & send one today.`,
        cta: topLead.statusPhase === 'Draft Ready' ? 'Open Draft' : 'Email Prof',
        tone: 'indigo',
        onClick: () => (onSelectProf ? onSelectProf(topLead) : onOpenOutreach()),
      });
    }

    if (savedUnsubmitted.length > 0) {
      const soonest = savedUnsubmitted[0];
      list.push({
        id: 'schol_submit',
        title: `Move "${soonest.sch.name}" toward submission`,
        subtitle: `${savedUnsubmitted.length} saved scholarship${savedUnsubmitted.length > 1 ? 's are' : ' is'} not yet submitted${soonest.info.daysLeft !== null ? ` · closest due in ${Math.max(0, soonest.info.daysLeft)}d` : ''}.`,
        cta: 'Open Tracker',
        tone: 'emerald',
        onClick: () => onOpenScholarships('tracker'),
      });
    }

    if (catalogStats.totalMatched > 0 && activeScholsTotal < goals.scholarshipGoal) {
      list.push({
        id: 'matched_pool',
        title: `${catalogStats.strongCount || catalogStats.totalMatched} matched tracks fit your profile right now`,
        subtitle: `${catalogStats.moiCount} MOI-friendly & ${catalogStats.emjmCount} Erasmus Mundus tracks ready to shortlist.`,
        cta: 'Explore Matches',
        tone: 'indigo',
        onClick: () => onOpenScholarships('programs'),
      });
    }

    if (list.length === 0) {
      list.push({
        id: 'discover',
        title: 'Run your next scholarship & professor wave',
        subtitle: 'Add more target universities and contact 2–3 new labs to strengthen your funded offer odds.',
        cta: 'Find Matches',
        tone: 'indigo',
        onClick: () => onOpenScholarships('programs'),
      });
    }

    return list.slice(0, 4);
  }, [
    missingVaultCount,
    missingScholarshipCount,
    followUps,
    followUpsList,
    unemailedProfs,
    savedUnsubmitted,
    catalogStats,
    activeScholsTotal,
    goals.scholarshipGoal,
    onOpenVault,
    onSelectProf,
    onOpenOutreach,
    onOpenScholarships,
  ]);

  const incompleteChecklistTasks = useMemo(() => {
    const items = [];
    for (const sch of openScholarships) {
      const checklist = Array.isArray(sch.checklistItems) ? sch.checklistItems : [];
      for (const item of checklist) {
        if (!item?.completed) {
          items.push({
            scholarshipId: sch.id,
            scholarshipName: sch.name,
            itemId: item.id,
            label: item.label || item.title || 'Complete required document',
            notes: item.notes || item.detail || '',
            dueDate: item.dueDate || '',
            checklist,
          });
        }
      }
    }
    return items.sort((a, b) => {
      const ta = a.dueDate ? Date.parse(`${a.dueDate}T12:00:00`) : Number.MAX_SAFE_INTEGER;
      const tb = b.dueDate ? Date.parse(`${b.dueDate}T12:00:00`) : Number.MAX_SAFE_INTEGER;
      return ta - tb;
    });
  }, [openScholarships]);

  const formatTaskDueMeta = (dueDateStr) => {
    if (!dueDateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dueDateStr)) return null;
    const dueMs = Date.parse(`${dueDateStr}T23:59:59`);
    if (Number.isNaN(dueMs)) return null;
    const days = Math.ceil((dueMs - nowTs) / (1000 * 60 * 60 * 24));
    if (days < 0) return { label: `Overdue ${Math.abs(days)}d`, cls: 'bg-rose-500/15 border-rose-500/35 text-rose-300' };
    if (days === 0) return { label: 'Due today', cls: 'bg-rose-500/15 border-rose-500/35 text-rose-300' };
    if (days <= 3) return { label: `Due in ${days}d`, cls: 'bg-amber-500/15 border-amber-500/35 text-amber-300' };
    return { label: `Due ${dueDateStr}`, cls: 'bg-indigo-500/15 border-indigo-500/30 text-indigo-300' };
  };

  const totalOngoingTasksCount =
    incompleteChecklistTasks.length +
    savedUnsubmitted.length +
    followUpsList.length +
    unemailedProfs.length +
    (missingVaultCount + missingScholarshipCount > 0 ? 1 : 0);

  const handleToggleChecklistTask = (task) => {
    if (!onUpdateScholarshipField) return;
    const next = task.checklist.map((item) =>
      item.id === task.itemId ? { ...item, completed: !item.completed } : item
    );
    onUpdateScholarshipField(task.scholarshipId, 'checklistItems', next);
  };

  const profsRemaining = Math.max(0, goals.profGoal - contacted);
  const scholsRemaining = Math.max(0, goals.scholarshipGoal - activeScholsTotal);

  const nudgeHeadline = useMemo(() => {
    if (profsRemaining === 0 && scholsRemaining === 0) {
      return 'Target hit — keep the momentum rolling into your next intake wave.';
    }
    if (momentumStats.actionsToday === 0) {
      return 'One small win today keeps your applications ahead of upcoming deadlines.';
    }
    if (profsRemaining > 0 && profsRemaining <= 3) {
      return `Just ${profsRemaining} more professor email${profsRemaining === 1 ? '' : 's'} to hit your outreach goal.`;
    }
    if (scholsRemaining > 0 && scholsRemaining <= 2) {
      return `Only ${scholsRemaining} more active scholarship${scholsRemaining === 1 ? '' : 's'} to reach your funding target.`;
    }
    return `You logged ${momentumStats.actionsToday} progress action${momentumStats.actionsToday === 1 ? '' : 's'} today — consistency compounds into funded offers.`;
  }, [profsRemaining, scholsRemaining, momentumStats.actionsToday]);

  const actionToneClasses = {
    amber: 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/40 text-amber-200',
    rose: 'bg-rose-500/15 hover:bg-rose-500/25 border-rose-500/40 text-rose-200',
    emerald: 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/40 text-emerald-200',
    indigo: 'bg-indigo-600 hover:bg-indigo-500 border-indigo-500 text-white',
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-10">
      {/* Header & Streak Strip */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-100">Command Center</h2>
          <p className="text-sm text-slate-400 mt-1">{nudgeHeadline}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowOngoingTasks(true)}
            className="text-left bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-amber-500/50 rounded-xl px-4 py-2.5 flex items-center gap-2.5 transition-colors cursor-pointer group"
          >
            <Flame size={18} className={momentumStats.streakDays > 0 ? 'text-amber-400 shrink-0' : 'text-slate-500 shrink-0'} />
            <div className="text-xs leading-tight">
              <p className="font-bold text-slate-100 tabular-nums">
                {momentumStats.streakDays > 0 ? `${momentumStats.streakDays}-Day Action Streak` : 'Start Today’s Streak'}
              </p>
              <p className="text-slate-400 tabular-nums">
                {momentumStats.actionsToday} done today · {totalOngoingTasksCount} ongoing task{totalOngoingTasksCount === 1 ? '' : 's'}
              </p>
            </div>
            <ChevronRight size={15} className="text-slate-500 group-hover:text-amber-300 transition-colors shrink-0 ml-1" />
          </button>

          <button
            type="button"
            onClick={() => onOpenScholarships('programs')}
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold inline-flex items-center transition-colors whitespace-nowrap shrink-0"
          >
            <Sparkles size={14} className="mr-1.5" /> Apply to Matches
          </button>
        </div>
      </div>

      {/* Urgent Deadlines Banner (Real Scarcity) */}
      {urgentScholarships.length > 0 && (
        <div className="bg-amber-500/10 border border-amber-500/35 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Bell size={18} className="text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs">
              <p className="font-bold text-amber-200 tabular-nums">
                {urgentScholarships.length} Scholarship Deadline{urgentScholarships.length > 1 ? 's' : ''} Closing Within 14 Days
              </p>
              <p className="text-slate-300 mt-0.5">
                {urgentScholarships.slice(0, 2).map(({ sch, info }) => `${sch.name} (${info.label})`).join(' · ')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpenScholarships('tracker')}
            className="text-xs font-bold text-amber-300 hover:text-amber-200 flex items-center whitespace-nowrap shrink-0"
          >
            Finish Application <ChevronRight size={14} className="ml-1" />
          </button>
        </div>
      )}

      {/* Primary 6 KPI Cards — Clickable & Tabular */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onOpenScholarships('programs')}
          className="text-left bg-slate-900 hover:border-indigo-500/60 p-5 rounded-xl border border-slate-800 flex items-start space-x-4 transition-colors group"
        >
          <div className="p-3 bg-indigo-500/10 text-indigo-400 rounded-lg shrink-0">
            <Award size={22} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-400 font-medium">Scholarships Matched</p>
              <ArrowRight size={14} className="text-slate-600 group-hover:text-indigo-400 transition-colors shrink-0" />
            </div>
            <p className="text-2xl font-bold text-slate-100 tabular-nums mt-0.5">
              {catalogStats.loading && totalMatchedDisplay === 0 ? (
                <Loader2 size={18} className="animate-spin text-indigo-400 inline" />
              ) : (
                totalMatchedDisplay
              )}
            </p>
            <p className="text-[11px] text-slate-400 mt-1 tabular-nums truncate">
              {catalogStats.strongCount > 0 ? `${catalogStats.strongCount} strong · ` : ''}
              {catalogStats.moiCount > 0 ? `${catalogStats.moiCount} MOI-friendly · ` : ''}
              {catalogStats.emjmCount > 0 ? `${catalogStats.emjmCount} EMJM` : 'View matched tracks'}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenUniversities}
          className="text-left bg-slate-900 hover:border-cyan-500/50 p-5 rounded-xl border border-slate-800 flex items-start space-x-4 transition-colors group"
        >
          <div className="p-3 bg-cyan-500/10 text-cyan-400 rounded-lg shrink-0">
            <Building2 size={22} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-400 font-medium">Universities Applying</p>
              <ArrowRight size={14} className="text-slate-600 group-hover:text-cyan-400 transition-colors shrink-0" />
            </div>
            <p className="text-2xl font-bold text-slate-100 tabular-nums mt-0.5">
              {universityStats.totalTrackedUnis}
            </p>
            <p className="text-[11px] text-slate-400 mt-1 tabular-nums truncate">
              {universityStats.targetListCount} target list · {universityStats.activeTargetApps} active applications
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onOpenScholarships('tracker')}
          className="text-left bg-slate-900 hover:border-pink-500/50 p-5 rounded-xl border border-slate-800 flex items-start space-x-4 transition-colors group"
        >
          <div className="p-3 bg-pink-500/10 text-pink-400 rounded-lg shrink-0">
            <GraduationCap size={22} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-400 font-medium">Active Scholarships</p>
              <ArrowRight size={14} className="text-slate-600 group-hover:text-pink-400 transition-colors shrink-0" />
            </div>
            <p className="text-2xl font-bold text-slate-100 tabular-nums mt-0.5">
              {activeScholsTotal}
            </p>
            <p className="text-[11px] text-slate-400 mt-1 tabular-nums truncate">
              {submittedSchols} submitted · {inProgressSchols} preparing · {savedUnsubmitted.length} saved
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenOutreach}
          className="text-left bg-slate-900 hover:border-blue-500/50 p-5 rounded-xl border border-slate-800 flex items-start space-x-4 transition-colors group"
        >
          <div className="p-3 bg-blue-500/10 text-blue-400 rounded-lg shrink-0">
            <Send size={22} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-400 font-medium">Professors Emailed</p>
              <ArrowRight size={14} className="text-slate-600 group-hover:text-blue-400 transition-colors shrink-0" />
            </div>
            <p className="text-2xl font-bold text-slate-100 tabular-nums mt-0.5">{contacted}</p>
            <p className="text-[11px] text-slate-400 mt-1 tabular-nums truncate">
              {unemailedProfs.length} waiting to mail · {totalLeads} total leads
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenOutreach}
          className={`text-left bg-slate-900 p-5 rounded-xl border flex items-start space-x-4 transition-colors group ${
            followUps > 0 ? 'border-amber-500/45 hover:border-amber-400' : 'border-slate-800 hover:border-amber-500/40'
          }`}
        >
          <div className="p-3 bg-amber-500/10 text-amber-400 rounded-lg shrink-0">
            <Clock size={22} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-400 font-medium">Follow-ups Needed</p>
              <ArrowRight size={14} className="text-slate-600 group-hover:text-amber-400 transition-colors shrink-0" />
            </div>
            <p className="text-2xl font-bold text-slate-100 tabular-nums mt-0.5">{followUps}</p>
            <p className="text-[11px] text-slate-400 mt-1 truncate">
              {followUps > 0 ? 'Overdue — nudge politely today' : 'All follow-ups up to date'}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenOutreach}
          className="text-left bg-slate-900 hover:border-emerald-500/50 p-5 rounded-xl border border-slate-800 flex items-start space-x-4 transition-colors group"
        >
          <div className="p-3 bg-emerald-500/10 text-emerald-400 rounded-lg shrink-0">
            <TrendingUp size={22} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-400 font-medium">Reply Rate</p>
              <ArrowRight size={14} className="text-slate-600 group-hover:text-emerald-400 transition-colors shrink-0" />
            </div>
            <p className="text-2xl font-bold text-slate-100 tabular-nums mt-0.5">{replyPct.toFixed(1)}%</p>
            <p className="text-[11px] text-slate-400 mt-1 tabular-nums truncate">
              {replied} repl{replied === 1 ? 'y' : 'ies'} received of {contacted} sent
            </p>
          </div>
        </button>
      </div>

      {/* Momentum Row: Next Best Actions (Left) + Goal Progress (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Today's High-Impact Moves */}
        <div className="lg:col-span-3 bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
                <Mail size={18} className="text-indigo-400" /> Next Best Actions
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Start with one high-leverage step right now to avoid stalling on deadlines.
              </p>
            </div>
            <span className="text-xs text-slate-400 tabular-nums">
              {nextActions.length} prioritized
            </span>
          </div>

          <div className="divide-y divide-slate-800">
            {nextActions.map((item) => (
              <div
                key={item.id}
                className="py-3.5 first:pt-1 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-semibold text-slate-100 leading-snug">{item.title}</p>
                  <p className="text-xs text-slate-400 leading-relaxed">{item.subtitle}</p>
                </div>
                <button
                  type="button"
                  onClick={item.onClick}
                  className={`px-3.5 py-2 rounded-lg border text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${actionToneClasses[item.tone] || actionToneClasses.indigo}`}
                >
                  {item.cta}
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Weekly / Cycle Goal Progress (Goal-Gradient Effect) */}
        <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
                <Target size={18} className="text-emerald-400" /> Application Momentum
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Adjustable targets to keep outreach & applications moving.
              </p>
            </div>
            <span className="text-sm font-bold text-emerald-300 tabular-nums">
              {overallMomentumPct}%
            </span>
          </div>

          <div className="space-y-4 text-xs">
            {/* Professor Goal */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                  <User size={13} className="text-indigo-400" /> Professors Contacted
                </span>
                <div className="flex items-center gap-1.5 tabular-nums">
                  <span className="text-slate-300 font-bold">{contacted} / {goals.profGoal}</span>
                  <button
                    type="button"
                    aria-label="Decrease professor goal"
                    onClick={() => adjustGoal('profGoal', -1, 1, 50)}
                    className="p-0.5 rounded border border-slate-700 text-slate-400 hover:text-white"
                  >
                    <Minus size={10} />
                  </button>
                  <button
                    type="button"
                    aria-label="Increase professor goal"
                    onClick={() => adjustGoal('profGoal', 1, 1, 50)}
                    className="p-0.5 rounded border border-slate-700 text-slate-400 hover:text-white"
                  >
                    <Plus size={10} />
                  </button>
                </div>
              </div>
              <div className="h-2 rounded-full bg-slate-950 overflow-hidden border border-slate-800">
                <div className="h-full bg-indigo-500 transition-all duration-300" style={{ width: `${profProgressPct}%` }} />
              </div>
            </div>

            {/* Scholarship Goal */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                  <Award size={13} className="text-emerald-400" /> Scholarships Applied / Active
                </span>
                <div className="flex items-center gap-1.5 tabular-nums">
                  <span className="text-slate-300 font-bold">{activeScholsTotal} / {goals.scholarshipGoal}</span>
                  <button
                    type="button"
                    aria-label="Decrease scholarship goal"
                    onClick={() => adjustGoal('scholarshipGoal', -1, 1, 30)}
                    className="p-0.5 rounded border border-slate-700 text-slate-400 hover:text-white"
                  >
                    <Minus size={10} />
                  </button>
                  <button
                    type="button"
                    aria-label="Increase scholarship goal"
                    onClick={() => adjustGoal('scholarshipGoal', 1, 1, 30)}
                    className="p-0.5 rounded border border-slate-700 text-slate-400 hover:text-white"
                  >
                    <Plus size={10} />
                  </button>
                </div>
              </div>
              <div className="h-2 rounded-full bg-slate-950 overflow-hidden border border-slate-800">
                <div className="h-full bg-emerald-500 transition-all duration-300" style={{ width: `${scholProgressPct}%` }} />
              </div>
            </div>

            {/* University Goal */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                  <Building2 size={13} className="text-cyan-400" /> Universities Tracked
                </span>
                <div className="flex items-center gap-1.5 tabular-nums">
                  <span className="text-slate-300 font-bold">{universityStats.totalTrackedUnis} / {goals.uniGoal}</span>
                  <button
                    type="button"
                    aria-label="Decrease university goal"
                    onClick={() => adjustGoal('uniGoal', -1, 1, 30)}
                    className="p-0.5 rounded border border-slate-700 text-slate-400 hover:text-white"
                  >
                    <Minus size={10} />
                  </button>
                  <button
                    type="button"
                    aria-label="Increase university goal"
                    onClick={() => adjustGoal('uniGoal', 1, 1, 30)}
                    className="p-0.5 rounded border border-slate-700 text-slate-400 hover:text-white"
                  >
                    <Plus size={10} />
                  </button>
                </div>
              </div>
              <div className="h-2 rounded-full bg-slate-950 overflow-hidden border border-slate-800">
                <div className="h-full bg-cyan-500 transition-all duration-300" style={{ width: `${uniProgressPct}%` }} />
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-3 text-xs">
            <span className="text-slate-400">
              Profile Readiness: <strong className="text-slate-200 tabular-nums">{profilePowerPct}%</strong>
            </span>
            <button
              type="button"
              onClick={onOpenVault}
              className="text-indigo-400 hover:text-indigo-300 font-semibold whitespace-nowrap"
            >
              {profilePowerPct < 100 ? 'Complete Vault' : 'Edit Vault'}
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Split: Deadline Radar + Outreach Conversion Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Closest Deadlines Radar */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
                <Calendar size={18} className="text-amber-400" /> Closest Open Deadlines
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">Saved scholarships sorted by urgency.</p>
            </div>
            <button
              type="button"
              onClick={() => onOpenScholarships('tracker')}
              className="text-xs font-semibold text-indigo-400 hover:text-indigo-300 whitespace-nowrap"
            >
              View Tracker
            </button>
          </div>

          {upcomingDeadlines.length === 0 ? (
            <div className="py-6 text-center space-y-2.5 text-xs text-slate-400">
              <p>No active scholarship deadlines saved yet.</p>
              <button
                type="button"
                onClick={() => onOpenScholarships('programs')}
                className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold"
              >
                Save From {totalMatchedDisplay || '52'} Matched Programs
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-800">
              {upcomingDeadlines.map(({ sch, info }) => (
                <button
                  key={sch.id}
                  type="button"
                  onClick={() => onOpenScholarships('tracker')}
                  className="w-full text-left py-3 first:pt-1 last:pb-0 flex items-center justify-between gap-3 hover:opacity-90 transition-opacity"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-100 truncate">{sch.name}</p>
                    <p className="text-xs text-slate-400 mt-0.5 truncate">
                      {sch.country || 'International'} · {normalizeScholarshipStatus(sch.status)}
                    </p>
                  </div>
                  <span className={`text-xs font-bold tabular-nums whitespace-nowrap shrink-0 inline-flex items-center gap-1 ${
                    info.type === 'urgent' ? 'text-rose-300' : info.type === 'soon' ? 'text-amber-300' : 'text-emerald-300'
                  }`}>
                    {info.type === 'urgent' && <AlertTriangle size={12} />}
                    {info.type === 'open' && <CheckCircle size={12} />}
                    {info.label}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Outreach Pipeline Donut */}
        <div className="bg-slate-900 p-6 rounded-xl border border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="w-full sm:w-1/2 space-y-4">
            <div>
              <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
                <PieChart size={18} className="text-indigo-400" /> Outreach Pipeline
              </h3>
              <p className="text-xs text-slate-400 mt-1">Conversion snapshot across professors you’ve contacted.</p>
            </div>
            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-300 font-medium inline-flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" /> Replies Received
                </span>
                <span className="font-bold text-slate-100 tabular-nums">{replied}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-300 font-medium inline-flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0" /> Follow-up Needed
                </span>
                <span className="font-bold text-slate-100 tabular-nums">{followUps}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-300 font-medium inline-flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-600 shrink-0" /> Awaiting Response
                </span>
                <span className="font-bold text-slate-100 tabular-nums">{awaiting}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenOutreach}
              className="text-xs font-bold text-indigo-400 hover:text-indigo-300 inline-flex items-center"
            >
              Open Professors CRM <ArrowRight size={13} className="ml-1" />
            </button>
          </div>
          <div className="w-full sm:w-1/2 flex justify-center">
            <div
              className="w-40 h-40 rounded-full relative transition-transform duration-300 hover:scale-105"
              style={{ background: pieGradient }}
            >
              <div className="w-20 h-20 bg-slate-950 rounded-full absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center flex-col border border-slate-800">
                <span className="text-xl font-bold text-slate-100 tabular-nums">{contacted}</span>
                <span className="text-[10px] font-semibold text-slate-500">Sent</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Ongoing Application Tasks Modal (opened by clicking Action Streak widget) */}
      {showOngoingTasks && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowOngoingTasks(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[85vh] bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-5 bg-slate-950 border-b border-slate-800 flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 shrink-0">
                  <Flame size={20} />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-100 tabular-nums">
                    {momentumStats.streakDays > 0 ? `${momentumStats.streakDays}-Day Action Streak` : 'Ongoing Application Tasks'}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                    {momentumStats.actionsToday} action{momentumStats.actionsToday === 1 ? '' : 's'} logged today · {totalOngoingTasksCount} ongoing task{totalOngoingTasksCount === 1 ? '' : 's'} left across your applications
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowOngoingTasks(false)}
                aria-label="Close ongoing tasks"
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white shrink-0"
              >
                <X size={16} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {totalOngoingTasksCount === 0 ? (
                <div className="text-center py-8 space-y-2">
                  <CheckCircle size={32} className="text-emerald-400 mx-auto" />
                  <p className="text-sm font-bold text-slate-100">All caught up right now!</p>
                  <p className="text-xs text-slate-400">
                    Add more target scholarships or professor leads to keep building your streak.
                  </p>
                </div>
              ) : (
                <>
                  {/* Missing Document Vault Items */}
                  {missingVaultCount + missingScholarshipCount > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-amber-300">
                        Document Vault & Profile
                      </h4>
                      <button
                        type="button"
                        onClick={() => { setShowOngoingTasks(false); onOpenVault(); }}
                        className="w-full text-left p-3.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/15 border border-amber-500/30 flex items-center justify-between gap-3 transition-colors"
                      >
                        <div className="text-xs">
                          <p className="font-bold text-amber-200">Complete remaining profile fields</p>
                          <p className="text-slate-300 mt-0.5 tabular-nums">
                            {missingVaultCount + missingScholarshipCount} item{missingVaultCount + missingScholarshipCount === 1 ? '' : 's'} missing — required for sharper matching and chat guidance
                          </p>
                        </div>
                        <span className="text-xs font-bold text-amber-300 shrink-0 inline-flex items-center">
                          Open Vault <ArrowRight size={13} className="ml-1" />
                        </span>
                      </button>
                    </div>
                  )}

                  {/* Incomplete Scholarship Checklist Tasks */}
                  {incompleteChecklistTasks.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-300 tabular-nums">
                        Pending Document Checklist ({incompleteChecklistTasks.length})
                      </h4>
                      <div className="space-y-1.5">
                        {incompleteChecklistTasks.slice(0, 15).map((task) => {
                          const dueMeta = formatTaskDueMeta(task.dueDate);
                          return (
                            <button
                              key={`${task.scholarshipId}_${task.itemId}`}
                              type="button"
                              onClick={() => handleToggleChecklistTask(task)}
                              className="w-full text-left p-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 flex items-start gap-3 transition-colors"
                            >
                              {onUpdateScholarshipField ? (
                                <Square size={16} className="text-slate-500 shrink-0 mt-0.5" />
                              ) : (
                                <CheckSquare size={16} className="text-indigo-400 shrink-0 mt-0.5" />
                              )}
                              <div className="min-w-0 flex-1 text-xs">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <p className="font-semibold text-slate-100">{task.label}</p>
                                  {dueMeta && (
                                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold tabular-nums shrink-0 ${dueMeta.cls}`}>
                                      <Calendar size={10} /> {dueMeta.label}
                                    </span>
                                  )}
                                </div>
                                {task.notes && (
                                  <p className="text-slate-400 mt-0.5 line-clamp-2">{task.notes}</p>
                                )}
                                <p className="text-slate-500 mt-0.5 truncate">{task.scholarshipName}</p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Unsubmitted Scholarships */}
                  {savedUnsubmitted.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-300 tabular-nums">
                        Scholarships In Progress ({savedUnsubmitted.length})
                      </h4>
                      <div className="space-y-1.5">
                        {savedUnsubmitted.slice(0, 8).map(({ sch, info }) => (
                          <button
                            key={sch.id}
                            type="button"
                            onClick={() => { setShowOngoingTasks(false); onOpenScholarships('tracker'); }}
                            className="w-full text-left p-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 flex items-center justify-between gap-3 transition-colors"
                          >
                            <div className="min-w-0 text-xs">
                              <p className="font-bold text-slate-100 truncate">{sch.name}</p>
                              <p className="text-slate-400 mt-0.5 truncate">
                                {normalizeScholarshipStatus(sch.status)} · {sch.country || 'International'}
                              </p>
                            </div>
                            <span className={`text-[11px] font-bold shrink-0 tabular-nums ${
                              info.type === 'urgent' ? 'text-rose-300' : info.type === 'soon' ? 'text-amber-300' : 'text-emerald-300'
                            }`}>
                              {info.label}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Professor Follow-Ups */}
                  {followUpsList.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-rose-300 tabular-nums">
                        Professor Follow-Ups Overdue ({followUpsList.length})
                      </h4>
                      <div className="space-y-1.5">
                        {followUpsList.slice(0, 6).map((prof) => (
                          <button
                            key={prof.id}
                            type="button"
                            onClick={() => {
                              setShowOngoingTasks(false);
                              if (onSelectProf) onSelectProf(prof);
                              else onOpenOutreach();
                            }}
                            className="w-full text-left p-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 flex items-center justify-between gap-3 transition-colors"
                          >
                            <div className="min-w-0 text-xs">
                              <p className="font-bold text-slate-100 truncate">{prof.name}</p>
                              <p className="text-slate-400 mt-0.5 truncate">{prof.university || 'Target University'} · {prof.statusPhase}</p>
                            </div>
                            <span className="text-xs font-bold text-rose-300 shrink-0">Follow Up</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Unemailed Professor Leads / Draft Ready */}
                  {unemailedProfs.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-sky-300 tabular-nums">
                        Unsent Professor Outreach ({unemailedProfs.length})
                      </h4>
                      <div className="space-y-1.5">
                        {unemailedProfs.slice(0, 6).map((prof) => (
                          <button
                            key={prof.id}
                            type="button"
                            onClick={() => {
                              setShowOngoingTasks(false);
                              if (onSelectProf) onSelectProf(prof);
                              else onOpenOutreach();
                            }}
                            className="w-full text-left p-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 flex items-center justify-between gap-3 transition-colors"
                          >
                            <div className="min-w-0 text-xs">
                              <p className="font-bold text-slate-100 truncate">{prof.name}</p>
                              <p className="text-slate-400 mt-0.5 truncate">
                                {prof.university || 'Target University'} · {prof.statusPhase || 'Lead'}
                                {prof.matchScore ? ` · ${prof.matchScore}% match` : ''}
                              </p>
                            </div>
                            <span className="text-xs font-bold text-indigo-300 shrink-0">
                              {prof.statusPhase === 'Draft Ready' ? 'Send Draft' : 'Email Prof'}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-950 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
              <span>Tip: Drafting/sending emails, saving scholarships, or advancing status extends your daily streak.</span>
              <button
                type="button"
                onClick={() => setShowOngoingTasks(false)}
                className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-bold"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
