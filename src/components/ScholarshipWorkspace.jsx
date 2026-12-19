import React, { useCallback, useMemo, useState } from 'react';
import {
  AlertTriangle, ArrowRight, Award, Bell, Bookmark, Calendar,
  CheckCircle, ChevronRight, Clock, ExternalLink, Heart, Loader2,
  Lock, MessageSquare, Plus, RefreshCw, Search, Send, ShieldCheck, Sparkles, XCircle
} from 'lucide-react';
import ScholarshipDetailsPage from './ScholarshipDetailsPage';
import MatchedProgramsExplorer from './MatchedProgramsExplorer';
import {
  DEADLINE_WINDOW_OPTIONS,
  DEGREE_LEVEL_OPTIONS,
  FUNDING_TYPE_OPTIONS,
  SCHOLARSHIP_COUNSELOR_PROMPTS,
  SCHOLARSHIP_EXAMPLE_PROMPTS,
  SCHOLARSHIP_STATUSES,
  getDeadlineReminderInfo,
  getUmbrellaProgramMeta,
  isScholarshipClosed,
  matchesSubjectQuery,
  normalizeExternalUrl,
  normalizeScholarshipRecord,
  parseScholarshipDeadline,
} from '../utils/scholarships';

export default function ScholarshipWorkspace({
  savedScholarships,
  discoveryState,
  isDiscovering,
  vaultData,
  vaultProfile = {},
  missingProfileFields,
  onGoToVault,
  onRunDiscovery,
  onAskCounselor,
  onOpenManualModal,
  onSaveScholarship,
  targetUniversities = [],
  onAddProgramToCrm,
  onToggleFavorite,
  onUpdateScholarshipField,
  onDeleteScholarship,
  onGenerateReadiness,
  isGeneratingReadiness,
  readinessError,
  programResearchState = null,
  isRunningProgramResearch = false,
  onRunProgramDeepResearch,
  onSendAppChatMessage,
  initialSubTab = 'discovery',
}) {
  const [nowMs] = useState(() => Date.now());
  const [subTab, setSubTab] = useState(initialSubTab);
  const [activeDetailsId, setActiveDetailsId] = useState(null);
  const [activeDetailsSource, setActiveDetailsSource] = useState(null); // 'saved' | 'discovery'
  const [activeDetailsSection, setActiveDetailsSection] = useState('overview'); // 'overview' | 'programs'

  // Interactive Counselor Q&A State
  const [counselorOpen, setCounselorOpen] = useState(false);
  const [counselorInput, setCounselorInput] = useState('');
  const [counselorMessages, setCounselorMessages] = useState([]);
  const [isAskingCounselor, setIsAskingCounselor] = useState(false);
  const [counselorError, setCounselorError] = useState('');

  // Discovery Search & Filters
  const [nlQuery, setNlQuery] = useState('');
  const [filterCountry, setFilterCountry] = useState('All');
  const [filterDegree, setFilterDegree] = useState('All');
  const [filterSubject, setFilterSubject] = useState('');
  const [filterFunding, setFilterFunding] = useState('All');
  const [filterDeadlineWindow, setFilterDeadlineWindow] = useState('All');
  const [filterMatchTier, setFilterMatchTier] = useState('All');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [sortBy, setSortBy] = useState('match');

  // Tracker Filters
  const [trackerSearch, setTrackerSearch] = useState('');
  const [trackerStatusFilter, setTrackerStatusFilter] = useState('All');
  const [trackerCountryFilter, setTrackerCountryFilter] = useState('All');
  const [trackerFavoritesOnly, setTrackerFavoritesOnly] = useState(false);
  const [trackerSortBy, setTrackerSortBy] = useState('deadline');

  const normalizedSaved = useMemo(
    () =>
      (savedScholarships || [])
        .map(normalizeScholarshipRecord)
        .filter((sch) => !isScholarshipClosed(sch, nowMs)),
    [savedScholarships, nowMs]
  );

  const discoveredList = useMemo(
    () =>
      (discoveryState?.scholarships || [])
        .map(normalizeScholarshipRecord)
        .filter((sch) => !isScholarshipClosed(sch, nowMs)),
    [discoveryState, nowMs]
  );

  const isProfileComplete = (missingProfileFields || []).length === 0;

  // Match helper: check if a discovered item is already saved in tracker by ID or normalized name
  const findSavedMatch = useCallback(
    (candidate) =>
      normalizedSaved.find(
        (s) =>
          s.id === candidate.id ||
          s.name?.trim().toLowerCase() === candidate.name?.trim().toLowerCase()
      ),
    [normalizedSaved]
  );

  // Deadline reminders for saved scholarships (open deadlines closing within 14 days)
  const urgentReminders = useMemo(() => {
    return normalizedSaved
      .map((sch) => ({ sch, info: getDeadlineReminderInfo(sch, nowMs) }))
      .filter(({ info }) => info.type === 'urgent')
      .sort((a, b) => (a.info.daysLeft ?? 999) - (b.info.daysLeft ?? 999));
  }, [normalizedSaved, nowMs]);

  // Resolve full-page details item (prefer live saved copy if saved so edits sync immediately)
  const activeScholarship = useMemo(() => {
    if (!activeDetailsId) return null;
    const inSaved = normalizedSaved.find((s) => s.id === activeDetailsId);
    if (inSaved) return { record: inSaved, saved: true };
    if (activeDetailsSource === 'discovery') {
      const inDiscovered = discoveredList.find((s) => s.id === activeDetailsId);
      if (inDiscovered) {
        const matchedSaved = findSavedMatch(inDiscovered);
        if (matchedSaved) return { record: matchedSaved, saved: true };
        return { record: inDiscovered, saved: false };
      }
    }
    return null;
  }, [activeDetailsId, activeDetailsSource, normalizedSaved, discoveredList, findSavedMatch]);

  // Filter & Sort Discovery Results
  const discoveryCountries = useMemo(
    () => ['All', ...new Set(discoveredList.map((s) => s.country).filter(Boolean))],
    [discoveredList]
  );

  const filteredDiscovered = useMemo(() => {
    return discoveredList
      .map((item) => {
        const savedVersion = findSavedMatch(item);
        return {
          ...item,
          isFavorite: savedVersion ? savedVersion.isFavorite : item.isFavorite,
          savedRecord: savedVersion || null,
        };
      })
      .filter((item) => {
        if (filterCountry !== 'All' && item.country !== filterCountry) return false;
        if (filterDegree !== 'All') {
          const target = filterDegree.toLowerCase();
          const isMastersFilter = target === "master's" || target === 'msc';
          const isPhdFilter = target === 'phd';
          const matchesDegree =
            item.degreeLevels.length === 0 ||
            item.degreeLevels.some((d) => {
              const lower = d.toLowerCase();
              if (isMastersFilter) return lower.includes('master') || lower.includes('msc') || lower.includes('ms ') || lower.includes('graduate');
              if (isPhdFilter) return lower.includes('phd') || lower.includes('doctoral') || lower.includes('doctorate') || lower.includes('dphil');
              return lower.includes(target);
            });
          if (!matchesDegree) return false;
        }
        if (filterSubject.trim() && !matchesSubjectQuery(item, filterSubject)) {
          return false;
        }
        if (
          filterFunding !== 'All' &&
          !String(item.fundingCoverage || item.amount || '')
            .toLowerCase()
            .includes(filterFunding.toLowerCase())
        ) {
          return false;
        }
        if (filterMatchTier !== 'All' && item.classification !== filterMatchTier) return false;
        if (favoritesOnly && !item.isFavorite) return false;

        if (filterDeadlineWindow !== 'All') {
          const reminder = getDeadlineReminderInfo(item, nowMs);
          if (
            filterDeadlineWindow === 'within_30' &&
            (reminder.daysLeft === null || reminder.daysLeft < 0 || reminder.daysLeft > 30)
          ) {
            return false;
          }
          if (
            filterDeadlineWindow === 'within_90' &&
            (reminder.daysLeft === null || reminder.daysLeft < 0 || reminder.daysLeft > 90)
          ) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'deadline') {
          const tsA = parseScholarshipDeadline(a) ?? Number.MAX_SAFE_INTEGER;
          const tsB = parseScholarshipDeadline(b) ?? Number.MAX_SAFE_INTEGER;
          return tsA - tsB;
        }
        return (b.matchPercentage ?? 0) - (a.matchPercentage ?? 0);
      });
  }, [
    discoveredList,
    findSavedMatch,
    filterCountry,
    filterDegree,
    filterSubject,
    filterFunding,
    filterDeadlineWindow,
    filterMatchTier,
    favoritesOnly,
    sortBy,
    nowMs,
  ]);

  // Filter & Sort Saved Tracker Items
  const trackerCountries = useMemo(
    () => ['All', ...new Set(normalizedSaved.map((s) => s.country).filter(Boolean))],
    [normalizedSaved]
  );

  const filteredTracker = useMemo(() => {
    const q = trackerSearch.trim().toLowerCase();
    return normalizedSaved
      .filter((s) => {
        if (trackerStatusFilter !== 'All' && s.status !== trackerStatusFilter) return false;
        if (trackerCountryFilter !== 'All' && s.country !== trackerCountryFilter) return false;
        if (trackerFavoritesOnly && !s.isFavorite) return false;
        if (q) {
          const hay = [s.name, s.provider, s.country, ...(s.eligibleDisciplines || [])]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (trackerSortBy === 'match') {
          return (b.matchPercentage ?? -1) - (a.matchPercentage ?? -1);
        }
        const tsA = parseScholarshipDeadline(a) ?? Number.MAX_SAFE_INTEGER;
        const tsB = parseScholarshipDeadline(b) ?? Number.MAX_SAFE_INTEGER;
        return tsA - tsB;
      });
  }, [
    normalizedSaved,
    trackerSearch,
    trackerStatusFilter,
    trackerCountryFilter,
    trackerFavoritesOnly,
    trackerSortBy,
  ]);

  const handleSearchSubmit = (e) => {
    e?.preventDefault();
    if (!isProfileComplete) return;
    onRunDiscovery({
      query: nlQuery,
      filters: {
        country: filterCountry !== 'All' ? filterCountry : '',
        degreeLevel: filterDegree !== 'All' ? filterDegree : '',
        subject: filterSubject,
        fundingType: filterFunding !== 'All' ? filterFunding : '',
      },
      forceRefresh: false,
    });
  };

  const resetDiscoveryFilters = () => {
    setFilterCountry('All');
    setFilterDegree('All');
    setFilterSubject('');
    setFilterFunding('All');
    setFilterDeadlineWindow('All');
    setFilterMatchTier('All');
    setFavoritesOnly(false);
  };

  const handleCounselorSubmit = async (questionOverride) => {
    const q = String(questionOverride ?? counselorInput).trim();
    if (!q || isAskingCounselor || !onAskCounselor) return;
    setCounselorError('');
    const nextHistory = [...counselorMessages, { role: 'user', text: q }];
    setCounselorMessages(nextHistory);
    if (questionOverride === undefined) setCounselorInput('');
    setCounselorOpen(true);
    setIsAskingCounselor(true);

    try {
      const answer = await onAskCounselor({
        question: q,
        history: counselorMessages,
        scholarships: discoveredList.length > 0 ? discoveredList : normalizedSaved,
      });
      setCounselorMessages((prev) => [...prev, { role: 'assistant', text: answer }]);
    } catch (err) {
      setCounselorError(err?.message || 'Counselor request failed. Please try again.');
    } finally {
      setIsAskingCounselor(false);
    }
  };

  // Full-Page Details Route
  if (activeScholarship) {
    return (
      <ScholarshipDetailsPage
        scholarship={activeScholarship.record}
        isSaved={activeScholarship.saved}
        initialSection={activeDetailsSection}
        savedScholarships={normalizedSaved}
        targetUniversities={targetUniversities}
        onAddProgramToCrm={onAddProgramToCrm}
        vaultProfile={vaultProfile}
        deepResearchState={programResearchState}
        isRunningDeepResearch={isRunningProgramResearch}
        onRunDeepResearch={onRunProgramDeepResearch}
        onGoToVault={onGoToVault}
        onSendAppChatMessage={onSendAppChatMessage}
        onAddTasksToChecklist={(sch, newTasks) => {
          let target = sch;
          if (!activeScholarship.saved) {
            target = onSaveScholarship(sch, 'Planning to Apply') || sch;
            if (target?.id) {
              setActiveDetailsId(target.id);
              setActiveDetailsSource('saved');
            }
          }
          const existing = Array.isArray(target?.checklistItems) ? target.checklistItems : [];
          const existingLabels = new Set(existing.map((i) => String(i?.label || '').trim().toLowerCase()));
          const ts = Date.now();
          const additions = (Array.isArray(newTasks) ? newTasks : [])
            .filter((t) => t?.title && !existingLabels.has(String(t.title).trim().toLowerCase()))
            .map((t, idx) => ({
              id: `chat_task_${ts}_${idx}`,
              label: String(t.title).trim(),
              notes: String(t.detail || '').trim(),
              dueDate: String(t.dueDate || '').trim(),
              required: false,
              completed: false,
              source: 'app_chat',
            }));
          if (additions.length > 0 && target?.id) {
            onUpdateScholarshipField(target.id, 'checklistItems', [...existing, ...additions]);
          }
        }}
        onBack={() => {
          setActiveDetailsId(null);
          setActiveDetailsSection('overview');
        }}
        onSaveScholarship={(sch, initialStage = 'Saved') => {
          const saved = onSaveScholarship(sch, initialStage);
          if (saved?.id && sch.id === activeScholarship.record.id) {
            setActiveDetailsId(saved.id);
            setActiveDetailsSource('saved');
          }
        }}
        onToggleFavorite={onToggleFavorite}
        onUpdateField={onUpdateScholarshipField}
        onDeleteScholarship={(id) => {
          onDeleteScholarship(id);
          setActiveDetailsId(null);
        }}
        onGenerateReadiness={async (sch) => {
          // Ensure saved if checklist is generated so progress persists
          let target = sch;
          if (!activeScholarship.saved) {
            target = onSaveScholarship(sch, 'Saved') || sch;
            if (target?.id) {
              setActiveDetailsId(target.id);
              setActiveDetailsSource('saved');
            }
          }
          await onGenerateReadiness(target);
        }}
        isGeneratingReadiness={isGeneratingReadiness}
        readinessError={readinessError}
      />
    );
  }

  const renderClassificationBadge = (classification) => {
    if (classification === 'Strong Match') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 whitespace-nowrap">
          <CheckCircle size={12} className="text-emerald-400 shrink-0" /> Strong Match
        </span>
      );
    }
    if (classification === 'Not Eligible') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-md bg-rose-500/15 border border-rose-500/30 text-rose-300 whitespace-nowrap">
          <XCircle size={12} className="text-rose-400 shrink-0" /> Not Eligible
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-300 whitespace-nowrap">
        <AlertTriangle size={12} className="text-amber-400 shrink-0" /> Potential Match
      </span>
    );
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300 max-w-7xl pb-12">
      {/* Header & Mode Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-100">Scholarship Discovery & Tracker</h2>
          <p className="text-sm text-slate-400 mt-1">
            Search verified opportunities matched against your Document Vault and manage application deadlines.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center p-1 bg-slate-900 border border-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setSubTab('discovery')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-bold transition-colors whitespace-nowrap ${
                subTab === 'discovery'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              AI Discovery
            </button>
            <button
              type="button"
              onClick={() => setSubTab('programs')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-bold transition-colors whitespace-nowrap tabular-nums ${
                subTab === 'programs'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Matched Programs (52)
            </button>
            <button
              type="button"
              onClick={() => setSubTab('tracker')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-bold transition-colors whitespace-nowrap tabular-nums ${
                subTab === 'tracker'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              My Tracker ({normalizedSaved.length})
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenManualModal}
            className="bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 px-3.5 py-2 rounded-lg text-xs font-bold flex items-center transition-colors whitespace-nowrap"
          >
            <Plus size={15} className="mr-1.5 text-emerald-400" /> Add Manually
          </button>
        </div>
      </div>

      {/* Deadline Reminders Banner for Saved Scholarships */}
      {urgentReminders.length > 0 && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Bell size={18} className="text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <p className="font-bold text-amber-200">
                {urgentReminders.length} Saved Scholarship{urgentReminders.length > 1 ? 's' : ''} Need Deadline Attention
              </p>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-300">
                {urgentReminders.slice(0, 3).map(({ sch, info }) => (
                  <button
                    key={sch.id}
                    type="button"
                    onClick={() => {
                      setActiveDetailsId(sch.id);
                      setActiveDetailsSource('saved');
                    }}
                    className="underline hover:text-white text-left tabular-nums"
                  >
                    {sch.name} ({info.label})
                  </button>
                ))}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSubTab('tracker')}
            className="text-xs font-bold text-amber-300 hover:text-amber-200 whitespace-nowrap shrink-0 flex items-center"
          >
            Review Tracker <ChevronRight size={14} className="ml-1" />
          </button>
        </div>
      )}

      {/* ========================================== */}
      {/* TAB 1: AI SCHOLARSHIP DISCOVERY & MATCHING */}
      {/* ========================================== */}
      {subTab === 'discovery' && (
        <div className="space-y-6">
          {!isProfileComplete ? (
            <div className="bg-slate-900 border border-amber-500/40 rounded-xl p-6 space-y-5">
              <div className="flex items-start gap-3">
                <div className="p-2.5 rounded-lg bg-amber-500/15 text-amber-400 shrink-0">
                  <Lock size={20} />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-100">
                    Complete Your Eligibility Profile in Document Vault First
                  </h3>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    Accurate scholarship matching evaluates your nationality, completed qualification, discipline, CGPA, degree target, English proficiency, and funding goal—never field of study alone. Complete the missing details below to unlock personalized AI matching.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {missingProfileFields.map((req) => (
                  <div
                    key={req.key}
                    className="flex items-center gap-2 px-3 py-2 rounded-lg border bg-slate-950 border-slate-800 text-xs text-slate-300"
                  >
                    <AlertTriangle size={14} className="text-amber-400 shrink-0" />
                    <span>{req.label}</span>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onGoToVault}
                  className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-2.5 px-5 rounded-lg text-sm flex items-center transition-colors"
                >
                  Complete Profile in Document Vault <ArrowRight size={16} className="ml-2" />
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('tracker')}
                  className="bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-300 font-semibold py-2.5 px-4 rounded-lg text-xs"
                >
                  View Saved Scholarships ({normalizedSaved.length})
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Profile Sync Strip & Natural Language Search */}
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-400 pb-3 border-b border-slate-800">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <span className="font-semibold text-slate-200 inline-flex items-center">
                      <ShieldCheck size={14} className="mr-1.5 text-emerald-400" /> Profile Synced:
                    </span>
                    <span>{vaultData.nationality}</span>
                    <span aria-hidden="true">·</span>
                    <span>{vaultData.targetDegree} in {vaultData.academicDiscipline}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">CGPA {vaultData.cgpa}</span>
                    <span aria-hidden="true">·</span>
                    <span>{vaultData.englishTestType}{vaultData.englishScore ? ` (${vaultData.englishScore})` : ''}</span>
                    <span aria-hidden="true">·</span>
                    <span>{vaultData.fundingPreference}</span>
                  </div>
                  <button
                    type="button"
                    onClick={onGoToVault}
                    className="text-indigo-400 hover:text-indigo-300 font-semibold whitespace-nowrap shrink-0 text-left"
                  >
                    Edit Profile
                  </button>
                </div>

                <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2.5">
                  <div className="relative flex-1">
                    <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                    <input
                      type="text"
                      value={nlQuery}
                      onChange={(e) => setNlQuery(e.target.value)}
                      placeholder="Ask naturally, e.g. Find fully funded Master's scholarships in Data Science in Europe for Bangladesh..."
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg pl-10 pr-4 py-3 text-sm text-slate-100 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isDiscovering}
                    className="bg-indigo-600 hover:bg-indigo-500 text-white px-5 py-3 rounded-lg text-sm font-bold flex items-center justify-center disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    {isDiscovering ? <Loader2 size={16} className="mr-2 animate-spin" /> : <Sparkles size={16} className="mr-2" />}
                    {isDiscovering ? 'Searching Official Portals...' : 'Find Matching Scholarships'}
                  </button>
                </form>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold text-slate-500">Examples:</span>
                  {SCHOLARSHIP_EXAMPLE_PROMPTS.map((example, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setNlQuery(example)}
                      className="text-[11px] text-slate-300 hover:text-white bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-md px-2.5 py-1 transition-colors text-left truncate max-w-xs sm:max-w-sm"
                    >
                      {example}
                    </button>
                  ))}
                </div>

                {/* Structured Filters & Sort */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 pt-2">
                  <select
                    aria-label="Filter by country"
                    value={filterCountry}
                    onChange={(e) => setFilterCountry(e.target.value)}
                    className="bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded-lg px-3 py-2 outline-none focus:border-indigo-500"
                  >
                    {discoveryCountries.map((c) => (
                      <option key={c} value={c}>{c === 'All' ? 'All Countries' : c}</option>
                    ))}
                  </select>

                  <select
                    aria-label="Filter by degree level"
                    value={filterDegree}
                    onChange={(e) => setFilterDegree(e.target.value)}
                    className="bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded-lg px-3 py-2 outline-none focus:border-indigo-500"
                  >
                    <option value="All">All Degrees</option>
                    {DEGREE_LEVEL_OPTIONS.map((deg) => (
                      <option key={deg} value={deg}>{deg}</option>
                    ))}
                  </select>

                  <input
                    type="text"
                    aria-label="Filter by subject or keyword"
                    value={filterSubject}
                    onChange={(e) => setFilterSubject(e.target.value)}
                    placeholder="Subject or keyword..."
                    className="bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded-lg px-3 py-2 outline-none focus:border-indigo-500"
                  />

                  <select
                    aria-label="Filter by funding type"
                    value={filterFunding}
                    onChange={(e) => setFilterFunding(e.target.value)}
                    className="bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded-lg px-3 py-2 outline-none focus:border-indigo-500"
                  >
                    <option value="All">All Funding Types</option>
                    {FUNDING_TYPE_OPTIONS.map((f) => (
                      <option key={f} value={f}>{f}</option>
                    ))}
                  </select>

                  <select
                    aria-label="Filter by deadline window"
                    value={filterDeadlineWindow}
                    onChange={(e) => setFilterDeadlineWindow(e.target.value)}
                    className="bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded-lg px-3 py-2 outline-none focus:border-indigo-500"
                  >
                    {DEADLINE_WINDOW_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>

                  <select
                    aria-label="Sort scholarships"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded-lg px-3 py-2 outline-none focus:border-indigo-500 font-semibold"
                  >
                    <option value="match">Sort: Best Match %</option>
                    <option value="deadline">Sort: Earliest Deadline</option>
                  </select>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {['All', 'Strong Match', 'Potential Match', 'Not Eligible'].map((tier) => (
                      <button
                        key={tier}
                        type="button"
                        onClick={() => setFilterMatchTier(tier)}
                        className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                          filterMatchTier === tier
                            ? 'bg-indigo-600/25 border border-indigo-500 text-indigo-200'
                            : 'bg-slate-950 border border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {tier === 'All' ? 'All Matches' : tier}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setFavoritesOnly((prev) => !prev)}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold border flex items-center transition-colors whitespace-nowrap ${
                      favoritesOnly
                        ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Heart size={12} className={`mr-1.5 ${favoritesOnly ? 'fill-rose-400 text-rose-400' : ''}`} />
                    Favorites Only
                  </button>
                </div>
              </div>

              {/* Loading Skeleton State */}
              {isDiscovering && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  {[0, 1, 2, 3].map((idx) => (
                    <div key={idx} className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4 animate-pulse">
                      <div className="h-5 bg-slate-800 rounded w-3/4" />
                      <div className="h-3.5 bg-slate-800 rounded w-1/2" />
                      <div className="h-16 bg-slate-950 border border-slate-800 rounded-lg" />
                      <div className="flex justify-between">
                        <div className="h-8 bg-slate-800 rounded w-28" />
                        <div className="h-8 bg-slate-800 rounded w-32" />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Error State */}
              {!isDiscovering && discoveryState?.error && (
                <div className="bg-rose-500/10 border border-rose-500/40 text-rose-300 rounded-xl p-4 text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle size={18} className="shrink-0 mt-0.5 text-rose-400" />
                    <span>{discoveryState.error}</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleSearchSubmit}
                    className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200 whitespace-nowrap shrink-0"
                  >
                    Retry Search
                  </button>
                </div>
              )}

              {/* Match Tier Counts & Counselor Toggle */}
              {!isDiscovering && discoveredList.length > 0 && (
                <div className="space-y-5">
                  {/* Academic Counselor Executive Brief */}
                  {discoveryState.counselorBrief?.summary && (
                    <div className="bg-slate-900 border border-indigo-500/35 rounded-xl p-5 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
                        <div className="flex items-center gap-2.5">
                          <Sparkles size={18} className="text-indigo-400 shrink-0" />
                          <div>
                            <h3 className="text-sm font-bold text-slate-100">
                              Academic Scholarship Counselor Assessment
                            </h3>
                            <p className="text-xs text-slate-400">
                              Tailored to {vaultData.fullName ? `${vaultData.fullName}'s` : 'your'} academic history, CGPA {vaultData.cgpa}, and {vaultData.englishTestType} status
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setCounselorOpen((prev) => !prev)}
                          className="px-3.5 py-2 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white inline-flex items-center transition-colors whitespace-nowrap shrink-0"
                        >
                          <MessageSquare size={14} className="mr-1.5" />
                          {counselorOpen ? 'Hide Counselor Chat' : 'Ask Counselor Follow-Up'}
                        </button>
                      </div>

                      <p className="text-sm text-slate-200 leading-relaxed">
                        {discoveryState.counselorBrief.summary}
                      </p>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                        {discoveryState.counselorBrief.profileStrengths?.length > 0 && (
                          <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-1.5">
                            <p className="font-bold text-emerald-400">Profile Strengths</p>
                            <ul className="space-y-1 text-slate-300">
                              {discoveryState.counselorBrief.profileStrengths.map((s, i) => (
                                <li key={i} className="flex items-start gap-2">
                                  <CheckCircle size={12} className="text-emerald-400 shrink-0 mt-0.5" />
                                  <span>{s}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {discoveryState.counselorBrief.profileGaps?.length > 0 && (
                          <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-1.5">
                            <p className="font-bold text-amber-400">Key Gaps & Immediate Priorities</p>
                            <ul className="space-y-1 text-slate-300">
                              {discoveryState.counselorBrief.profileGaps.map((g, i) => (
                                <li key={i} className="flex items-start gap-2">
                                  <AlertTriangle size={12} className="text-amber-400 shrink-0 mt-0.5" />
                                  <span>{g}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>

                      {discoveryState.counselorBrief.recommendedStrategy && (
                        <p className="text-xs text-indigo-200 bg-indigo-500/10 border border-indigo-500/25 rounded-lg p-3 leading-relaxed">
                          <strong className="text-indigo-300">Recommended Game Plan:</strong>{' '}
                          {discoveryState.counselorBrief.recommendedStrategy}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Interactive Counselor Follow-Up Drawer */}
                  {(counselorOpen || (!discoveryState.counselorBrief?.summary && discoveredList.length > 0)) && onAskCounselor && (
                    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <MessageSquare size={16} className="text-indigo-400" />
                          <h3 className="text-sm font-bold text-slate-100">
                            Ask Your Academic Scholarship Counselor
                          </h3>
                        </div>
                        <span className="text-xs text-slate-400">
                          Uses your Document Vault + current {discoveredList.length} matches
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {SCHOLARSHIP_COUNSELOR_PROMPTS.map((qText, idx) => (
                          <button
                            key={idx}
                            type="button"
                            disabled={isAskingCounselor}
                            onClick={() => handleCounselorSubmit(qText)}
                            className="text-[11px] text-slate-300 hover:text-white bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-md px-2.5 py-1.5 transition-colors text-left"
                          >
                            {qText}
                          </button>
                        ))}
                      </div>

                      {counselorMessages.length > 0 && (
                        <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                          {counselorMessages.map((msg, idx) => (
                            <div
                              key={idx}
                              className={`p-3.5 rounded-lg text-xs leading-relaxed whitespace-pre-wrap ${
                                msg.role === 'user'
                                  ? 'bg-indigo-600/20 border border-indigo-500/40 text-indigo-100 ml-6'
                                  : 'bg-slate-950 border border-slate-800 text-slate-200 mr-6'
                              }`}
                            >
                              <p className="font-bold text-[11px] mb-1 text-slate-400">
                                {msg.role === 'user' ? 'You' : 'Scholarship Counselor'}
                              </p>
                              {msg.text}
                            </div>
                          ))}
                          {isAskingCounselor && (
                            <div className="flex items-center gap-2 text-xs text-slate-400 px-2">
                              <Loader2 size={14} className="animate-spin text-indigo-400" />
                              Reviewing your academic profile and programme rules...
                            </div>
                          )}
                        </div>
                      )}

                      {counselorError && (
                        <p className="text-xs text-rose-300">{counselorError}</p>
                      )}

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleCounselorSubmit();
                        }}
                        className="flex gap-2"
                      >
                        <input
                          type="text"
                          value={counselorInput}
                          onChange={(e) => setCounselorInput(e.target.value)}
                          placeholder="Ask a follow-up question about eligibility, MOI vs IELTS, US direct PhD, or strategy..."
                          className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                        />
                        <button
                          type="submit"
                          disabled={isAskingCounselor || !counselorInput.trim()}
                          className="px-4 py-2.5 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white inline-flex items-center disabled:opacity-50 whitespace-nowrap"
                        >
                          <Send size={14} className="mr-1.5" /> Ask
                        </button>
                      </form>
                    </div>
                  )}

                  {/* Metadata & Re-verify Strip */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-200 text-sm tabular-nums">
                        {filteredDiscovered.length} of {discoveredList.length} Matching Scholarships
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {discoveryState.cached
                          ? 'Loaded from 14-day verified cache (0 quota used)'
                          : discoveryState.grounded
                            ? 'Verified via live Google Search'
                            : 'Official Scholarship Registry + AI Counselor Audit'}
                      </span>
                      {discoveredList.some((s) => s.classification === 'Strong Match') && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-300 font-semibold tabular-nums">
                            {discoveredList.filter((s) => s.classification === 'Strong Match').length} Strong
                          </span>
                        </>
                      )}
                      {discoveredList.some((s) => s.classification === 'Potential Match') && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-300 font-semibold tabular-nums">
                            {discoveredList.filter((s) => s.classification === 'Potential Match').length} Potential
                          </span>
                        </>
                      )}
                      {discoveredList.some((s) => s.classification === 'Not Eligible') && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-rose-300 font-semibold tabular-nums">
                            {discoveredList.filter((s) => s.classification === 'Not Eligible').length} Not Eligible
                          </span>
                        </>
                      )}
                    </div>
                    {discoveryState.cached && (
                      <button
                        type="button"
                        onClick={() =>
                          onRunDiscovery({
                            query: nlQuery,
                            filters: {
                              country: filterCountry !== 'All' ? filterCountry : '',
                              degreeLevel: filterDegree !== 'All' ? filterDegree : '',
                              subject: filterSubject,
                              fundingType: filterFunding !== 'All' ? filterFunding : '',
                            },
                            forceRefresh: true,
                          })
                        }
                        className="text-indigo-400 hover:text-indigo-300 font-semibold flex items-center"
                      >
                        <RefreshCw size={12} className="mr-1" /> Refresh Live
                      </button>
                    )}
                  </div>

                  {/* Results Grid or Filtered-Empty */}
                  {filteredDiscovered.length === 0 ? (
                    <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center space-y-3">
                      <p className="text-sm font-semibold text-slate-200">
                        No scholarships match your active client-side filters ({discoveredList.length} found before filtering).
                      </p>
                      <button
                        type="button"
                        onClick={resetDiscoveryFilters}
                        className="px-4 py-2 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white"
                      >
                        Reset Filters
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                      {filteredDiscovered.map((sch) => {
                        const savedMatch = sch.savedRecord;
                        const officialHref = normalizeExternalUrl(sch.officialUrl || sch.portalUrl);
                        const reminder = getDeadlineReminderInfo(sch, nowMs);
                        const nextNeeded = sch.unmetRequirements?.[0] || sch.uncertainRequirements?.[0] || sch.additionalInfoNeeded?.[0] || '';

                        return (
                          <div
                            key={sch.id}
                            className="bg-slate-900 border border-slate-800 hover:border-indigo-500/60 rounded-xl p-5 flex flex-col gap-3.5 transition-colors"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <h3 className="font-bold text-base text-slate-100 leading-snug">{sch.name}</h3>
                                <p className="text-xs text-slate-400 mt-1">
                                  {sch.provider} · {sch.country}
                                </p>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="text-sm font-bold text-slate-100 tabular-nums">
                                  {sch.matchPercentage}%
                                </span>
                                <button
                                  type="button"
                                  aria-label={sch.isFavorite ? 'Remove favorite' : 'Add to favorites'}
                                  onClick={() => {
                                    if (savedMatch) {
                                      onToggleFavorite(savedMatch.id);
                                    } else {
                                      onSaveScholarship({ ...sch, isFavorite: true }, 'Saved');
                                    }
                                  }}
                                  className="p-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-400 hover:text-rose-400 transition-colors"
                                >
                                  <Heart size={14} className={sch.isFavorite ? 'fill-rose-400 text-rose-400' : ''} />
                                </button>
                              </div>
                            </div>

                            {/* Clean Classification + Deadline */}
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              {renderClassificationBadge(sch.classification)}
                              <div className="text-xs text-slate-400 flex items-center gap-1.5 tabular-nums">
                                <Calendar size={12} className="text-amber-400 shrink-0" />
                                <span>{sch.closingDate || 'Check Official Site'}</span>
                                <span aria-hidden="true">·</span>
                                <span className="text-slate-300 font-medium">
                                  {sch.deadlineStatus || reminder.label}
                                </span>
                              </div>
                            </div>

                            {/* Unboxed Metadata: Funding, Degree, Disciplines */}
                            <div className="text-xs text-slate-400 space-y-1">
                              <p className="text-emerald-300 font-semibold">
                                {sch.fundingCoverage}{sch.amount && sch.amount !== sch.fundingCoverage ? ` — ${sch.amount}` : ''}
                              </p>
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                                {sch.degreeLevels?.length > 0 && (
                                  <span>{sch.degreeLevels.join(' / ')}</span>
                                )}
                                {sch.eligibleDisciplines?.length > 0 && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="truncate max-w-md">{sch.eligibleDisciplines.slice(0, 4).join(', ')}</span>
                                  </>
                                )}
                              </div>
                            </div>

                            {sch.whyItMatches && (
                              <p className="text-xs text-slate-300 leading-relaxed line-clamp-3">
                                {sch.whyItMatches}
                              </p>
                            )}

                            {/* Eligibility Tally & Next Info Needed */}
                            <div className="text-[11px] bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 space-y-1">
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
                                <span className="text-emerald-300 font-semibold">
                                  {sch.satisfiedRequirements?.length || 0} Satisfied
                                </span>
                                <span className="text-amber-300 font-semibold">
                                  {sch.uncertainRequirements?.length || 0} To Confirm
                                </span>
                                {(sch.unmetRequirements?.length || 0) > 0 && (
                                  <span className="text-rose-300 font-semibold">
                                    {sch.unmetRequirements.length} Unmet
                                  </span>
                                )}
                              </div>
                              {nextNeeded && (
                                <p className="text-slate-400 truncate">
                                  <strong className="text-slate-300">Key check:</strong> {nextNeeded}
                                </p>
                              )}
                            </div>

                            {/* Card Footer Actions */}
                            <div className="mt-auto pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveDetailsSection('overview');
                                    setActiveDetailsId(savedMatch ? savedMatch.id : sch.id);
                                    setActiveDetailsSource(savedMatch ? 'saved' : 'discovery');
                                  }}
                                  className="px-3 py-2 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white transition-colors"
                                >
                                  View Full Analysis
                                </button>

                                {(() => {
                                  const meta = getUmbrellaProgramMeta(sch);
                                  if (!meta) return null;
                                  return (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setActiveDetailsSection('programs');
                                        setActiveDetailsId(savedMatch ? savedMatch.id : sch.id);
                                        setActiveDetailsSource(savedMatch ? 'saved' : 'discovery');
                                      }}
                                      className="px-3 py-2 rounded-lg text-xs font-bold bg-slate-950 hover:bg-slate-800 border border-indigo-500/40 text-indigo-300 inline-flex items-center transition-colors whitespace-nowrap tabular-nums"
                                    >
                                      Explore {meta.count} Tracks <ArrowRight size={12} className="ml-1" />
                                    </button>
                                  );
                                })()}

                                {savedMatch ? (
                                  <select
                                    aria-label={`Stage for ${sch.name}`}
                                    value={savedMatch.status}
                                    onChange={(e) => onUpdateScholarshipField(savedMatch.id, 'status', e.target.value)}
                                    className="bg-slate-950 border border-emerald-500/40 text-emerald-300 text-xs font-semibold rounded-lg px-2.5 py-2 outline-none cursor-pointer"
                                  >
                                    {SCHOLARSHIP_STATUSES.map((st) => (
                                      <option key={st} value={st}>{st}</option>
                                    ))}
                                  </select>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => onSaveScholarship(sch, 'Saved')}
                                    className="px-3 py-2 rounded-lg text-xs font-bold bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 flex items-center transition-colors"
                                  >
                                    <Bookmark size={13} className="mr-1.5 text-emerald-400" /> Save
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => {
                                    if (savedMatch) {
                                      onUpdateScholarshipField(savedMatch.id, 'status', 'Application Submitted');
                                    } else {
                                      onSaveScholarship(sch, 'Application Submitted');
                                    }
                                  }}
                                  disabled={savedMatch?.status === 'Application Submitted'}
                                  className="px-2.5 py-2 rounded-lg text-xs font-semibold text-slate-300 hover:text-white bg-slate-950 border border-slate-800 hover:border-slate-700 disabled:opacity-50 transition-colors"
                                >
                                  {savedMatch?.status === 'Application Submitted' ? 'Applied' : 'Mark Applied'}
                                </button>
                              </div>

                              {officialHref && (
                                <a
                                  href={officialHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-xs font-semibold text-indigo-400 hover:text-indigo-300 inline-flex items-center whitespace-nowrap"
                                >
                                  Official Site <ExternalLink size={12} className="ml-1" />
                                </a>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Empty State When All Results Were Closed / Filtered Out */}
              {!isDiscovering && discoveryState && !discoveryState.error && discoveredList.length === 0 && (
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center space-y-3">
                  <Award size={26} className="text-indigo-400 mx-auto" />
                  <h3 className="text-base font-bold text-slate-100">No Open or Upcoming Scholarships Found for This Query</h3>
                  <p className="text-xs text-slate-400 max-w-lg mx-auto leading-relaxed">
                    Closed or deadline-passed cycles are automatically hidden. Try broadening your country, degree level, or query and search again.
                  </p>
                </div>
              )}

              {/* Initial Empty State Before First Search */}
              {!isDiscovering && !discoveryState && (
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-10 text-center space-y-3">
                  <Award size={28} className="text-indigo-400 mx-auto" />
                  <h3 className="text-base font-bold text-slate-100">Ready to Evaluate Scholarships Against Your Profile</h3>
                  <p className="text-xs text-slate-400 max-w-xl mx-auto leading-relaxed">
                    Click <strong className="text-slate-200">Find Matching Scholarships</strong> above or pick an example query. ScholarBridge will search official sources, evaluate all 11 eligibility rules, and rank scholarships tailored to your academic record.
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 1B: 52+ MATCHED PROGRAMS EXPLORER (EMJM, SH, DAAD...) */}
      {/* ========================================================= */}
      {subTab === 'programs' && (
        <MatchedProgramsExplorer
          scopeUmbrellaKey="all"
          vaultProfile={vaultProfile}
          savedScholarships={normalizedSaved}
          targetUniversities={targetUniversities}
          onSaveProgram={(record, stage) => onSaveScholarship(record, stage)}
          onAddProgramToCrm={onAddProgramToCrm}
          onRunDeepResearch={onRunProgramDeepResearch}
          deepResearchState={programResearchState}
          isRunningDeepResearch={isRunningProgramResearch}
          onGoToVault={onGoToVault}
        />
      )}

      {/* ========================================== */}
      {/* TAB 2: MY TRACKER & SAVED VAULT (7 STAGES) */}
      {/* ========================================== */}
      {subTab === 'tracker' && (
        <div className="space-y-5">
          {/* 7-Stage Pipeline Filter Bar */}
          <div className="flex flex-wrap gap-2">
            {['All', ...SCHOLARSHIP_STATUSES].map((stage) => {
              const count =
                stage === 'All'
                  ? normalizedSaved.length
                  : normalizedSaved.filter((s) => s.status === stage).length;
              return (
                <button
                  key={stage}
                  type="button"
                  onClick={() => setTrackerStatusFilter(stage)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap tabular-nums ${
                    trackerStatusFilter === stage
                      ? 'bg-indigo-600 border-indigo-500 text-white'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {stage} ({count})
                </button>
              );
            })}
          </div>

          {/* Search, Country, Favorites & Sort */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={16} />
              <input
                type="text"
                placeholder="Search saved scholarships, providers, countries..."
                value={trackerSearch}
                onChange={(e) => setTrackerSearch(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 text-slate-200 text-sm rounded-lg pl-9 pr-3 py-2.5 outline-none focus:border-indigo-500"
              />
            </div>

            <select
              value={trackerCountryFilter}
              onChange={(e) => setTrackerCountryFilter(e.target.value)}
              className="bg-slate-900 border border-slate-700 text-slate-200 text-sm rounded-lg px-3 py-2.5 outline-none focus:border-indigo-500"
            >
              {trackerCountries.map((c) => (
                <option key={c} value={c}>{c === 'All' ? 'All Countries' : c}</option>
              ))}
            </select>

            <select
              value={trackerSortBy}
              onChange={(e) => setTrackerSortBy(e.target.value)}
              className="bg-slate-900 border border-slate-700 text-slate-200 text-sm rounded-lg px-3 py-2.5 outline-none focus:border-indigo-500"
            >
              <option value="deadline">Sort: Deadline</option>
              <option value="match">Sort: Match Score</option>
            </select>

            <button
              type="button"
              onClick={() => setTrackerFavoritesOnly((p) => !p)}
              className={`px-3.5 py-2.5 rounded-lg text-xs font-bold border flex items-center justify-center whitespace-nowrap ${
                trackerFavoritesOnly
                  ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                  : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
              }`}
            >
              <Heart size={14} className={`mr-1.5 ${trackerFavoritesOnly ? 'fill-rose-400 text-rose-400' : ''}`} />
              Favorites
            </button>
          </div>

          {filteredTracker.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-10 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-300">No saved scholarships match your current filters.</p>
              <button
                type="button"
                onClick={() => setSubTab('discovery')}
                className="px-4 py-2 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white"
              >
                Discover Matching Scholarships
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {filteredTracker.map((s) => {
                const portalHref = normalizeExternalUrl(s.officialUrl || s.portalUrl);
                const reminder = getDeadlineReminderInfo(s);

                return (
                  <div
                    key={s.id}
                    className="bg-slate-900 border border-slate-800 hover:border-indigo-500/60 rounded-xl p-5 flex flex-col gap-4 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveDetailsId(s.id);
                            setActiveDetailsSource('saved');
                          }}
                          className="text-left font-bold text-base text-slate-100 hover:text-indigo-300 transition-colors"
                        >
                          {s.name}
                        </button>
                        <p className="text-xs text-slate-400 mt-1">
                          {s.provider || 'Provider not set'} · {s.country}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {typeof s.matchPercentage === 'number' && (
                          <span className="text-xs font-bold text-slate-200 tabular-nums">{s.matchPercentage}%</span>
                        )}
                        <button
                          type="button"
                          aria-label={s.isFavorite ? 'Remove favorite' : 'Favorite'}
                          onClick={() => onToggleFavorite(s.id)}
                          className="p-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-400 hover:text-rose-400 transition-colors"
                        >
                          <Heart size={14} className={s.isFavorite ? 'fill-rose-400 text-rose-400' : ''} />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-emerald-400 font-bold">{s.fundingCoverage || s.amount || 'Variable Funding'}</span>
                      <span
                        className={`inline-flex items-center gap-1 font-semibold tabular-nums ${
                          reminder.type === 'urgent'
                            ? 'text-amber-300'
                            : reminder.type === 'closed'
                              ? 'text-rose-400'
                              : 'text-slate-300'
                        }`}
                      >
                        <Clock size={12} /> {s.closingDate || s.resultDate || 'Deadline TBD'} · {reminder.label}
                      </span>
                    </div>

                    {s.classification && (
                      <div>{renderClassificationBadge(s.classification)}</div>
                    )}

                    <div className="mt-auto pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2">
                        <label className="text-[11px] font-bold text-slate-500">Stage:</label>
                        <select
                          aria-label={`Stage for ${s.name}`}
                          value={s.status}
                          onChange={(e) => onUpdateScholarshipField(s.id, 'status', e.target.value)}
                          className="bg-slate-950 border border-slate-700 text-slate-200 text-xs font-semibold rounded-md px-2.5 py-1.5 outline-none focus:border-indigo-500 cursor-pointer"
                        >
                          {SCHOLARSHIP_STATUSES.map((st) => (
                            <option key={st} value={st}>{st}</option>
                          ))}
                        </select>
                      </div>

                      <div className="flex items-center gap-3">
                        {portalHref && (
                          <a
                            href={portalHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs font-semibold text-indigo-400 hover:text-indigo-300 inline-flex items-center"
                          >
                            Open Portal <ExternalLink size={12} className="ml-1" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setActiveDetailsId(s.id);
                            setActiveDetailsSource('saved');
                          }}
                          className="text-xs font-bold text-slate-200 hover:text-indigo-300 inline-flex items-center"
                        >
                          Full Details <ChevronRight size={14} className="ml-0.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
