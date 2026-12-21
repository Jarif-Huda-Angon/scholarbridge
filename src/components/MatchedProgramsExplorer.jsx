import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { getApiAuthHeaders } from '../firebase';
import {
  AlertTriangle, Bookmark, Calendar, CheckCircle, Copy, Download, ExternalLink,
  Globe, LayoutGrid, Loader2, Plus, RefreshCw, Search, ShieldCheck, Sparkles,
  Table2, XCircle, Check
} from 'lucide-react';
import {
  MOI_FILTER_OPTIONS,
  getMoiStatusMeta,
  normalizeExternalUrl,
  programsToCsv,
  programsToMarkdownTable,
  subProgramToScholarshipRecord,
} from '../utils/scholarships';

export default function MatchedProgramsExplorer({
  scopeUmbrellaKey = 'all',
  scopeUmbrellaName = '',
  vaultProfile = {},
  savedScholarships = [],
  targetUniversities = [],
  onSaveProgram,
  onAddProgramToCrm,
  onRunDeepResearch,
  deepResearchState = null,
  isRunningDeepResearch = false,
  compactHeader = false,
  onGoToVault,
}) {
  const [catalogData, setCatalogData] = useState({
    programs: [],
    umbrellas: [],
    totalCatalogCount: 0,
    moiCounts: { all: 0, moi_accepted: 0, conditional: 0, ielts_required: 0 },
  });
  const [isLoadingCatalog, setIsLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState('');

  const [selectedUmbrella, setSelectedUmbrella] = useState(scopeUmbrellaKey || 'all');
  const [moiFilter, setMoiFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('match'); // 'match' | 'moi' | 'name'
  const [viewMode, setViewMode] = useState('table'); // 'table' | 'cards'
  const [dataSource, setDataSource] = useState('catalog'); // 'catalog' | 'ai'
  const [customPrompt, setCustomPrompt] = useState('');
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [crmNotice, setCrmNotice] = useState('');

  const isLockedToUmbrella = scopeUmbrellaKey && scopeUmbrellaKey !== 'all';
  const activeUmbrella = isLockedToUmbrella ? scopeUmbrellaKey : selectedUmbrella;
  const nationalityLabel = vaultProfile?.nationality || 'your country';
  const profileKey = useMemo(() => JSON.stringify({
    nationality: vaultProfile?.nationality || '',
    cgpa: vaultProfile?.cgpa || '',
    englishTestType: vaultProfile?.englishTestType || '',
    academicDiscipline: vaultProfile?.academicDiscipline || '',
    targetDegree: vaultProfile?.targetDegree || '',
    preferredDestinations: vaultProfile?.preferredDestinations || '',
    ongoingResearch: vaultProfile?.ongoingResearch || '',
    cvHead: String(vaultProfile?.cvSummary || '').slice(0, 400),
  }), [vaultProfile]);

  const [reloadNonce, setReloadNonce] = useState(0);

  const reloadCatalog = useCallback(() => {
    setIsLoadingCatalog(true);
    setCatalogError('');
    setReloadNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const headers = await getApiAuthHeaders();
        const response = await fetch('/api/generate', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            action: 'program_catalog',
            umbrellaKey: activeUmbrella,
            moiFilter: 'all',
            query: '',
            profile: JSON.parse(profileKey),
          }),
        });
        const data = await response.json();
        if (cancelled) return;
        if (!response.ok) {
          throw new Error(data?.message || data?.error || 'Could not load matched programmes.');
        }
        setCatalogData({
          programs: Array.isArray(data.programs) ? data.programs : [],
          umbrellas: Array.isArray(data.umbrellas) ? data.umbrellas : [],
          totalCatalogCount: data.totalCatalogCount || 0,
          moiCounts: data.moiCounts || { all: 0, moi_accepted: 0, conditional: 0, ielts_required: 0 },
        });
        setCatalogError('');
      } catch (err) {
        if (!cancelled) {
          setCatalogError(err?.message || 'Failed to load verified program catalog.');
        }
      } finally {
        if (!cancelled) setIsLoadingCatalog(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeUmbrella, profileKey, reloadNonce]);

  const savedLookup = useMemo(() => {
    const map = new Map();
    for (const s of savedScholarships || []) {
      const key = String(s.name || '').trim().toLowerCase();
      if (key) map.set(key, s);
      if (s.officialUrl) map.set(String(s.officialUrl).trim().toLowerCase(), s);
    }
    return map;
  }, [savedScholarships]);

  const findSaved = useCallback((prog) => {
    const title = prog.acronym && !String(prog.programName || '').includes(prog.acronym)
      ? `${prog.acronym} — ${prog.programName}`
      : prog.programName;
    return (
      savedLookup.get(String(title || '').trim().toLowerCase()) ||
      savedLookup.get(String(prog.programName || '').trim().toLowerCase()) ||
      (prog.officialUrl ? savedLookup.get(String(prog.officialUrl).trim().toLowerCase()) : null) ||
      null
    );
  }, [savedLookup]);

  const crmLookup = useMemo(() => {
    const set = new Set();
    for (const u of targetUniversities || []) {
      const name = String(u?.name || '').trim().toLowerCase();
      if (name) set.add(name);
      if (u?.officialUrl) set.add(String(u.officialUrl).trim().toLowerCase());
    }
    return set;
  }, [targetUniversities]);

  const isInCrm = useCallback((prog) => {
    const title = prog.acronym && !String(prog.programName || '').includes(prog.acronym)
      ? `${prog.acronym} — ${prog.programName}`
      : prog.programName;
    return (
      crmLookup.has(String(title || '').trim().toLowerCase()) ||
      crmLookup.has(String(prog.programName || '').trim().toLowerCase()) ||
      Boolean(prog.officialUrl && crmLookup.has(String(prog.officialUrl).trim().toLowerCase()))
    );
  }, [crmLookup]);

  const handleAddToCrmClick = (prog) => {
    if (!onAddProgramToCrm) return;
    onAddProgramToCrm(prog);
    const label = prog.acronym || prog.programName || 'Program';
    setCrmNotice(`${label} added to CRM & Scholarship Tracker`);
    setTimeout(() => setCrmNotice(''), 3500);
  };

  const hasMatchingAiResults = Boolean(
    deepResearchState &&
    Array.isArray(deepResearchState.programs) &&
    deepResearchState.programs.length > 0 &&
    (deepResearchState.umbrellaKey === activeUmbrella || !isLockedToUmbrella)
  );

  const activeRawList = dataSource === 'ai' && hasMatchingAiResults
    ? deepResearchState.programs
    : catalogData.programs;

  const filteredPrograms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const tokens = q ? q.split(/[\s,;]+/).filter((t) => t.length >= 2) : [];

    return activeRawList
      .filter((p) => {
        if (moiFilter !== 'all' && p.moiStatus !== moiFilter) return false;
        if (tokens.length > 0) {
          const hay = [
            p.acronym,
            p.programName,
            p.umbrellaName,
            p.countries,
            p.universities,
            ...(p.targetFields || []),
            p.moiRuleForNationality,
            p.moiRule,
            p.fundingType,
          ].filter(Boolean).join(' ').toLowerCase();
          if (!tokens.every((t) => hay.includes(t))) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'moi') {
          const rank = { moi_accepted: 0, conditional: 1, ielts_required: 2 };
          const diff = (rank[a.moiStatus] ?? 1) - (rank[b.moiStatus] ?? 1);
          if (diff !== 0) return diff;
          return (b.matchPercentage ?? 0) - (a.matchPercentage ?? 0);
        }
        if (sortBy === 'name') {
          return String(a.programName || '').localeCompare(String(b.programName || ''));
        }
        return (b.matchPercentage ?? 0) - (a.matchPercentage ?? 0);
      });
  }, [activeRawList, moiFilter, searchQuery, sortBy]);

  const liveMoiCounts = useMemo(() => ({
    all: activeRawList.length,
    moi_accepted: activeRawList.filter((p) => p.moiStatus === 'moi_accepted').length,
    conditional: activeRawList.filter((p) => p.moiStatus === 'conditional').length,
    ielts_required: activeRawList.filter((p) => p.moiStatus === 'ielts_required').length,
  }), [activeRawList]);

  const handleRunDeepAudit = async (forceRefresh = false) => {
    if (!onRunDeepResearch || isRunningDeepResearch) return;
    const ok = await onRunDeepResearch({
      umbrellaKey: activeUmbrella,
      umbrellaName: scopeUmbrellaName || (catalogData.umbrellas.find((u) => u.key === activeUmbrella)?.label || ''),
      customQuery: customPrompt,
      moiPreference: moiFilter === 'all' ? 'prefer_moi' : moiFilter,
      count: 10,
      forceRefresh,
    });
    if (ok) setDataSource('ai');
  };

  const handleCopyMarkdown = async () => {
    const md = programsToMarkdownTable(filteredPrograms, nationalityLabel);
    try {
      await navigator.clipboard.writeText(md);
      setCopiedNotice(true);
      setTimeout(() => setCopiedNotice(false), 2200);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleExportCsv = () => {
    const csv = programsToCsv(filteredPrograms);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `scholarbridge-programs-${activeUmbrella}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const renderMoiBadge = (status) => {
    const meta = getMoiStatusMeta(status);
    const Icon = status === 'moi_accepted' ? CheckCircle : status === 'ielts_required' ? XCircle : AlertTriangle;
    return (
      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-semibold whitespace-nowrap ${meta.tone}`}>
        <Icon size={11} className="shrink-0" /> {meta.label}
      </span>
    );
  };

  return (
    <div className="space-y-5">
      {/* Intro / AI Deep Advisor Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-1">
            <h3 className={`${compactHeader ? 'text-lg' : 'text-xl'} font-bold text-slate-100`}>
              {isLockedToUmbrella
                ? `${scopeUmbrellaName || 'Programme Tracks'} — Verified Sub-Programs (${catalogData.programs.length})`
                : `Matched Graduate Programs Across Europe, US & Asia (${catalogData.programs.length})`}
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed max-w-3xl">
              Compare individual tracks side-by-side — exact MOI rule for <strong className="text-slate-200">{nationalityLabel}</strong>, funding type, 2027–2028/2027–2029 deadlines, selection weighting (grades vs. research/experience), and official URLs. Run the AI Advisor to audit your full Document Vault & CV text.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {hasMatchingAiResults && (
              <div className="inline-flex items-center p-1 bg-slate-950 border border-slate-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => setDataSource('catalog')}
                  className={`px-3 py-1.5 rounded text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
                    dataSource === 'catalog' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Verified Catalog ({catalogData.programs.length})
                </button>
                <button
                  type="button"
                  onClick={() => setDataSource('ai')}
                  className={`px-3 py-1.5 rounded text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
                    dataSource === 'ai' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  AI Audit ({deepResearchState.programs.length})
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleCopyMarkdown}
              disabled={filteredPrograms.length === 0}
              className="px-3 py-2 rounded-lg text-xs font-semibold bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 inline-flex items-center disabled:opacity-50 whitespace-nowrap"
            >
              {copiedNotice ? <Check size={13} className="mr-1.5 text-emerald-400" /> : <Copy size={13} className="mr-1.5" />}
              {copiedNotice ? 'Copied Table' : 'Copy Table'}
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredPrograms.length === 0}
              className="px-3 py-2 rounded-lg text-xs font-semibold bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 inline-flex items-center disabled:opacity-50 whitespace-nowrap"
            >
              <Download size={13} className="mr-1.5" /> CSV
            </button>
          </div>
        </div>

        {/* Profile Readout + Run AI Deep Research Form */}
        <div className="pt-3 border-t border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <ShieldCheck size={14} className="text-emerald-400 shrink-0" />
              <span className="text-slate-200 font-semibold">Reading Document Vault:</span>
              <span>{nationalityLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">CGPA {vaultProfile?.cgpa || 'N/A'}</span>
              <span aria-hidden="true">·</span>
              <span>{vaultProfile?.englishTestType || 'English pending'}</span>
              <span aria-hidden="true">·</span>
              <span>{vaultProfile?.cvSummary ? `${Math.min(vaultProfile.cvSummary.length, 3500)} chars of CV loaded` : 'Add CV text for sharper ranking'}</span>
            </div>
            {onGoToVault && (
              <button
                type="button"
                onClick={onGoToVault}
                className="text-indigo-400 hover:text-indigo-300 font-semibold whitespace-nowrap shrink-0"
              >
                Update CV & Profile
              </button>
            )}
          </div>

          {onRunDeepResearch && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleRunDeepAudit(false);
              }}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <input
                type="text"
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
                placeholder={
                  isLockedToUmbrella
                    ? `Optional focus inside ${scopeUmbrellaName || 'this programme'}, e.g. Prefer MOI, AI/LLM, Cybersecurity, Computer Vision...`
                    : 'Optional focus, e.g. Prioritize 2027–2029 Erasmus Mundus & European AI/LLM Master’s accepting MOI...'
                }
                className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
              />
              <button
                type="submit"
                disabled={isRunningDeepResearch}
                className="px-4 py-2.5 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white inline-flex items-center justify-center disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                {isRunningDeepResearch ? (
                  <Loader2 size={14} className="mr-1.5 animate-spin" />
                ) : (
                  <Sparkles size={14} className="mr-1.5" />
                )}
                {isRunningDeepResearch
                  ? 'Researching 10 Programs...'
                  : hasMatchingAiResults
                    ? 'Refresh AI Advisor Audit'
                    : 'Run AI Deep Research (10 Verified)'}
              </button>
            </form>
          )}
        </div>

        {/* AI Deep Research Error / Advisor Summary */}
        {deepResearchState?.error && (
          <div className="bg-rose-500/10 border border-rose-500/35 text-rose-300 rounded-lg p-3 text-xs flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2">
              <AlertTriangle size={14} className="shrink-0 text-rose-400" />
              {deepResearchState.error}
            </span>
            <button
              type="button"
              onClick={() => handleRunDeepAudit(true)}
              className="px-2.5 py-1 rounded bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 font-semibold whitespace-nowrap shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {dataSource === 'ai' && hasMatchingAiResults && deepResearchState.advisorSummary && (
          <div className="bg-slate-950 border border-indigo-500/30 rounded-lg p-4 space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-indigo-300">
                Graduate Admissions Advisor Assessment ({deepResearchState.programs.length} Audited Programs)
              </span>
              <span className="text-slate-400">
                {deepResearchState.grounded ? 'Live Google Search Verified' : 'Verified Registry + AI Advisor Audit'}
              </span>
            </div>
            <p className="text-slate-200 leading-relaxed">{deepResearchState.advisorSummary}</p>
          </div>
        )}
      </div>

      {/* Filters Toolbar */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
        {/* Umbrella Switcher Row (shown when exploring globally) */}
        {!isLockedToUmbrella && catalogData.umbrellas.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pb-3 border-b border-slate-800">
            <button
              type="button"
              onClick={() => {
                setSelectedUmbrella('all');
                setDataSource('catalog');
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
                selectedUmbrella === 'all'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-950 border border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              All Programs ({catalogData.totalCatalogCount})
            </button>
            {catalogData.umbrellas.map((u) => (
              <button
                key={u.key}
                type="button"
                onClick={() => {
                  setSelectedUmbrella(u.key);
                  setDataSource('catalog');
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
                  selectedUmbrella === u.key
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-950 border border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {u.shortLabel} ({u.count})
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* MOI Filter Buttons */}
          <div className="flex flex-wrap items-center gap-1.5">
            {MOI_FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setMoiFilter(opt.value)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap tabular-nums border ${
                  moiFilter === opt.value
                    ? opt.value === 'moi_accepted'
                      ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200'
                      : opt.value === 'ielts_required'
                        ? 'bg-rose-500/20 border-rose-500/50 text-rose-200'
                        : 'bg-indigo-600/25 border-indigo-500 text-indigo-200'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label} ({liveMoiCounts[opt.value] ?? 0})
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-initial">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search AI, LLM, Cybersecurity, Italy..."
                className="w-full sm:w-56 bg-slate-950 border border-slate-800 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <select
              aria-label="Sort programs"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded-lg px-2.5 py-1.5 outline-none focus:border-indigo-500 font-semibold"
            >
              <option value="match">Sort: Best Match %</option>
              <option value="moi">Sort: MOI Friendly First</option>
              <option value="name">Sort: Programme Name</option>
            </select>

            <div className="inline-flex items-center p-0.5 bg-slate-950 border border-slate-800 rounded-lg">
              <button
                type="button"
                aria-label="Table view"
                onClick={() => setViewMode('table')}
                className={`p-1.5 rounded transition-colors ${viewMode === 'table' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'}`}
              >
                <Table2 size={14} />
              </button>
              <button
                type="button"
                aria-label="Cards view"
                onClick={() => setViewMode('cards')}
                className={`p-1.5 rounded transition-colors ${viewMode === 'cards' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'}`}
              >
                <LayoutGrid size={14} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Loading / Error */}
      {(isLoadingCatalog || isRunningDeepResearch) && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center space-y-2">
          <Loader2 size={22} className="animate-spin text-indigo-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-200">
            {isRunningDeepResearch
              ? 'Auditing your Document Vault against official 2027–2029 programme requirements...'
              : 'Matching verified programmes against your Document Vault...'}
          </p>
          <p className="text-xs text-slate-400">
            Checking MOI policies for {nationalityLabel}, funding tiers, deadlines, and selection weighting.
          </p>
        </div>
      )}

      {!isLoadingCatalog && catalogError && (
        <div className="bg-rose-500/10 border border-rose-500/35 text-rose-300 rounded-xl p-4 text-xs flex items-center justify-between">
          <span>{catalogError}</span>
          <button
            type="button"
            onClick={reloadCatalog}
            className="px-3 py-1.5 rounded bg-rose-500/20 text-rose-100 font-semibold inline-flex items-center"
          >
            <RefreshCw size={12} className="mr-1" /> Reload
          </button>
        </div>
      )}

      {/* Results Count */}
      {!isLoadingCatalog && !isRunningDeepResearch && !catalogError && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <div className="flex flex-wrap items-center gap-2 tabular-nums">
              <span className="font-bold text-slate-200">
                Showing {filteredPrograms.length} of {activeRawList.length} Matched Programs
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-300 font-semibold">
                {liveMoiCounts.moi_accepted} MOI Accepted
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-amber-300 font-semibold">
                {liveMoiCounts.conditional} Verify / Case-by-Case
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-rose-300 font-semibold">
                {liveMoiCounts.ielts_required} Require IELTS/TOEFL
              </span>
            </div>
            <span className="text-[11px] text-slate-500">
              Always confirm final intake deadlines and MOI clauses on the official programme site.
            </span>
          </div>

          {crmNotice && (
            <div className="bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 rounded-lg px-3.5 py-2 text-xs font-semibold flex items-center gap-2">
              <CheckCircle size={14} className="text-emerald-400 shrink-0" />
              <span>{crmNotice}</span>
            </div>
          )}

          {filteredPrograms.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-200">No programmes match these filters.</p>
              <button
                type="button"
                onClick={() => {
                  setMoiFilter('all');
                  setSearchQuery('');
                }}
                className="px-4 py-2 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white"
              >
                Reset Program Filters
              </button>
            </div>
          ) : viewMode === 'table' ? (
            /* HIGH-DENSITY ADVISOR COMPARISON TABLE */
            <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-950 border-b border-slate-800 text-slate-400">
                      <th className="py-3 px-4 font-semibold whitespace-nowrap">Actions</th>
                      <th className="py-3 px-4 font-semibold whitespace-nowrap">Program & Country</th>
                      <th className="py-3 px-3 font-semibold whitespace-nowrap">Match</th>
                      <th className="py-3 px-3 font-semibold whitespace-nowrap">MOI Rule ({nationalityLabel})</th>
                      <th className="py-3 px-3 font-semibold whitespace-nowrap">Deadline</th>
                      <th className="py-3 px-3 font-semibold whitespace-nowrap">Funding Type</th>
                      <th className="py-3 px-3 font-semibold whitespace-nowrap">Selection Weighting</th>
                      <th className="py-3 px-4 font-semibold min-w-[230px]">Why Your Profile Fits</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {filteredPrograms.map((prog) => {
                      const saved = findSaved(prog);
                      const inCrm = isInCrm(prog);
                      const officialHref = normalizeExternalUrl(prog.officialUrl);
                      return (
                        <tr key={prog.id} className="hover:bg-slate-800/40 align-top transition-colors">
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="flex flex-col items-start gap-1.5">
                              {onSaveProgram && (
                                <button
                                  type="button"
                                  disabled={Boolean(saved)}
                                  onClick={() => onSaveProgram(subProgramToScholarshipRecord(prog, 'Saved'), 'Saved')}
                                  className={`w-full justify-center px-2.5 py-1.5 rounded-md text-[11px] font-semibold inline-flex items-center border transition-colors ${
                                    saved
                                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 cursor-default'
                                      : 'bg-slate-950 hover:bg-slate-800 border-slate-700 text-slate-200'
                                  }`}
                                >
                                  {saved ? (
                                    <>
                                      <CheckCircle size={11} className="mr-1 shrink-0" /> Saved
                                    </>
                                  ) : (
                                    <>
                                      <Bookmark size={11} className="mr-1 text-emerald-400 shrink-0" /> Save Track
                                    </>
                                  )}
                                </button>
                              )}
                              {onAddProgramToCrm && (
                                <button
                                  type="button"
                                  disabled={inCrm}
                                  onClick={() => handleAddToCrmClick(prog)}
                                  className={`w-full justify-center px-2.5 py-1.5 rounded-md text-[11px] font-semibold inline-flex items-center border transition-colors ${
                                    inCrm
                                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 cursor-default'
                                      : 'bg-indigo-600/15 hover:bg-indigo-600/30 border-indigo-500/40 text-indigo-200'
                                  }`}
                                >
                                  {inCrm ? (
                                    <>
                                      <CheckCircle size={11} className="mr-1 shrink-0" /> Added to CRM
                                    </>
                                  ) : (
                                    <>
                                      <Plus size={11} className="mr-1 shrink-0" /> Add Program to CRM
                                    </>
                                  )}
                                </button>
                              )}
                              {officialHref && (
                                <a
                                  href={officialHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="w-full justify-center px-2.5 py-1.5 rounded-md text-[11px] font-bold bg-indigo-600 hover:bg-indigo-500 text-white inline-flex items-center"
                                >
                                  Official Site <ExternalLink size={11} className="ml-1 shrink-0" />
                                </a>
                              )}
                            </div>
                          </td>

                          <td className="py-3.5 px-4 min-w-[220px]">
                            <div className="space-y-1">
                              <p className="font-bold text-slate-100 leading-snug">
                                {prog.acronym && <span className="text-indigo-300 mr-1.5">{prog.acronym}</span>}
                                {prog.programName}
                              </p>
                              <p className="text-[11px] text-slate-400 inline-flex items-center gap-1">
                                <Globe size={11} className="shrink-0" /> {prog.countries}
                              </p>
                              {!isLockedToUmbrella && prog.umbrellaName && (
                                <p className="text-[11px] text-slate-500">{prog.umbrellaName}</p>
                              )}
                            </div>
                          </td>

                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <span className={`font-bold text-sm tabular-nums ${
                              prog.matchPercentage >= 82 ? 'text-emerald-300' : prog.matchPercentage >= 70 ? 'text-amber-300' : 'text-slate-300'
                            }`}>
                              {prog.matchPercentage}%
                            </span>
                            <p className="text-[10px] text-slate-400 mt-0.5">{prog.matchTier}</p>
                          </td>

                          <td className="py-3.5 px-3 min-w-[210px] space-y-1.5">
                            {renderMoiBadge(prog.moiStatus)}
                            <p className="text-[11px] text-slate-400 leading-relaxed">
                              {prog.moiRuleForNationality || prog.moiRule}
                            </p>
                          </td>

                          <td className="py-3.5 px-3 min-w-[145px] tabular-nums">
                            <p className="text-slate-200 font-medium inline-flex items-start gap-1">
                              <Calendar size={11} className="text-amber-400 shrink-0 mt-0.5" />
                              <span>{prog.deadline}</span>
                            </p>
                          </td>

                          <td className="py-3.5 px-3 min-w-[175px]">
                            <p className="text-emerald-300 font-medium leading-relaxed">{prog.fundingType}</p>
                          </td>

                          <td className="py-3.5 px-3 min-w-[190px]">
                            <p className="text-slate-300 leading-relaxed">{prog.selectionWeighting}</p>
                          </td>

                          <td className="py-3.5 px-4 min-w-[230px]">
                            <p className="text-slate-200 leading-relaxed">{prog.competitiveReason}</p>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            /* COMPACT CARDS VIEW */
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredPrograms.map((prog) => {
                const saved = findSaved(prog);
                const officialHref = normalizeExternalUrl(prog.officialUrl);
                return (
                  <div
                    key={prog.id}
                    className="bg-slate-900 border border-slate-800 hover:border-indigo-500/50 rounded-xl p-5 flex flex-col gap-3 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h4 className="font-bold text-sm text-slate-100 leading-snug">
                          {prog.acronym && <span className="text-indigo-300 mr-1.5">{prog.acronym}</span>}
                          {prog.programName}
                        </h4>
                        <p className="text-xs text-slate-400 mt-1">
                          {prog.countries} · {prog.degreeLevel}
                        </p>
                      </div>
                      <span className={`font-bold text-sm tabular-nums shrink-0 ${
                        prog.matchPercentage >= 82 ? 'text-emerald-300' : prog.matchPercentage >= 70 ? 'text-amber-300' : 'text-slate-300'
                      }`}>
                        {prog.matchPercentage}%
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {renderMoiBadge(prog.moiStatus)}
                      <span className="text-xs text-slate-300 tabular-nums">{prog.deadline}</span>
                    </div>

                    <p className="text-xs font-semibold text-emerald-300">{prog.fundingType}</p>

                    <div className="space-y-2 text-xs text-slate-300 bg-slate-950 border border-slate-800 rounded-lg p-3">
                      <p><strong className="text-slate-200">MOI ({nationalityLabel}):</strong> {prog.moiRuleForNationality || prog.moiRule}</p>
                      <p><strong className="text-slate-200">Selection:</strong> {prog.selectionWeighting}</p>
                      <p><strong className="text-indigo-300">Profile Fit:</strong> {prog.competitiveReason}</p>
                    </div>

                    <div className="mt-auto pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {onSaveProgram && (
                          <button
                            type="button"
                            disabled={Boolean(saved)}
                            onClick={() => onSaveProgram(subProgramToScholarshipRecord(prog, 'Saved'), 'Saved')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center border transition-colors ${
                              saved
                                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                                : 'bg-slate-950 hover:bg-slate-800 border-slate-700 text-slate-200'
                            }`}
                          >
                            {saved ? <CheckCircle size={12} className="mr-1" /> : <Bookmark size={12} className="mr-1 text-emerald-400" />}
                            {saved ? 'Saved in Tracker' : 'Save Track'}
                          </button>
                        )}
                        {onAddProgramToCrm && (
                          <button
                            type="button"
                            disabled={isInCrm(prog)}
                            onClick={() => handleAddToCrmClick(prog)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center border transition-colors ${
                              isInCrm(prog)
                                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                                : 'bg-indigo-600/15 hover:bg-indigo-600/30 border-indigo-500/40 text-indigo-200'
                            }`}
                          >
                            {isInCrm(prog) ? <CheckCircle size={12} className="mr-1" /> : <Plus size={12} className="mr-1" />}
                            {isInCrm(prog) ? 'Added to CRM' : 'Add Program to CRM'}
                          </button>
                        )}
                      </div>
                      {officialHref && (
                        <a
                          href={officialHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-semibold text-indigo-400 hover:text-indigo-300 inline-flex items-center"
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
        </>
      )}
    </div>
  );
}
