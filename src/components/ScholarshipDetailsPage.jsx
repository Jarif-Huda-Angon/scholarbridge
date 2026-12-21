import React, { useState } from 'react';
import {
  ArrowLeft, Award, Bookmark, Calendar, CheckCircle, AlertTriangle, XCircle,
  ExternalLink, Eye, EyeOff, Globe, Heart, Link as LinkIcon, Loader2,
  ShieldCheck, Sparkles, Trash2, BookOpen, FileText, Clock, MessageSquare
} from 'lucide-react';
import {
  SCHOLARSHIP_STATUSES,
  getDeadlineReminderInfo,
  getUmbrellaProgramMeta,
  normalizeExternalUrl,
  normalizeScholarshipStatus,
} from '../utils/scholarships';
import MatchedProgramsExplorer from './MatchedProgramsExplorer';
import ScholarshipAppChatbot from './ScholarshipAppChatbot';

const VerificationBadge = ({ verified }) =>
  verified ? (
    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
      <ShieldCheck size={12} className="text-emerald-400 shrink-0" /> Verified
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-300">
      <AlertTriangle size={12} className="text-amber-400 shrink-0" /> Needs Verification
    </span>
  );

export default function ScholarshipDetailsPage({
  scholarship,
  isSaved,
  onBack,
  onSaveScholarship,
  onToggleFavorite,
  onUpdateField,
  onDeleteScholarship,
  onGenerateReadiness,
  isGeneratingReadiness,
  readinessError,
  initialSection = 'overview',
  savedScholarships = [],
  targetUniversities = [],
  onAddProgramToCrm,
  vaultProfile = {},
  deepResearchState = null,
  isRunningDeepResearch = false,
  onRunDeepResearch,
  onGoToVault,
  onSendAppChatMessage,
  onAddTasksToChecklist,
}) {
  const [showPassword, setShowPassword] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const umbrellaMeta = getUmbrellaProgramMeta(scholarship);
  const [activeSection, setActiveSection] = useState(
    initialSection === 'programs' && umbrellaMeta
      ? 'programs'
      : initialSection === 'chat'
        ? 'chat'
        : 'overview'
  );

  if (!scholarship) return null;

  const status = normalizeScholarshipStatus(scholarship.status);
  const reminder = getDeadlineReminderInfo(scholarship);
  const officialHref = normalizeExternalUrl(scholarship.officialUrl || scholarship.portalUrl);
  const classification = scholarship.classification || 'Potential Match';
  const hasMatchAnalysis = typeof scholarship.matchPercentage === 'number' || Boolean(scholarship.whyItMatches);
  const checklist = Array.isArray(scholarship.checklistItems) ? scholarship.checklistItems : [];

  const classificationStyle =
    classification === 'Strong Match'
      ? {
          badge: 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300',
          icon: <CheckCircle size={15} className="text-emerald-400 shrink-0" />,
        }
      : classification === 'Not Eligible'
        ? {
            badge: 'bg-rose-500/15 border-rose-500/40 text-rose-300',
            icon: <XCircle size={15} className="text-rose-400 shrink-0" />,
          }
        : {
            badge: 'bg-amber-500/15 border-amber-500/40 text-amber-300',
            icon: <AlertTriangle size={15} className="text-amber-400 shrink-0" />,
          };

  const deadlineStyle =
    scholarship.deadlineStatus === 'Open'
      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
      : scholarship.deadlineStatus === 'Closed' || reminder.type === 'closed'
        ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
        : scholarship.deadlineStatus === 'Upcoming'
          ? 'bg-indigo-500/15 border-indigo-500/30 text-indigo-300'
          : 'bg-amber-500/15 border-amber-500/30 text-amber-300';

  const verifiedDateStr = scholarship.lastVerifiedAt
    ? new Date(scholarship.lastVerifiedAt).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    : 'Not yet verified';

  const handleToggleChecklistItem = (itemId) => {
    const next = checklist.map((item) =>
      item.id === itemId ? { ...item, completed: !item.completed } : item
    );
    onUpdateField(scholarship.id, 'checklistItems', next);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300 pb-12 max-w-6xl">
      {/* Top Breadcrumb & Primary Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div className="space-y-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center text-xs font-bold text-slate-400 hover:text-white transition-colors"
          >
            <ArrowLeft size={14} className="mr-1.5" /> Back to Scholarships
          </button>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-100 leading-tight">
            {scholarship.name}
          </h2>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-400">
            <span className="font-medium text-slate-200">{scholarship.provider || 'Official Provider'}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center"><Globe size={14} className="mr-1 text-slate-400" /> {scholarship.country}</span>
            {scholarship.degreeLevels?.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{scholarship.degreeLevels.join(' / ')}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="tabular-nums text-xs text-slate-400">Last verified: {verifiedDateStr}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {isSaved ? (
            <>
              <button
                type="button"
                onClick={() => onToggleFavorite(scholarship.id)}
                className={`px-3.5 py-2.5 rounded-lg text-xs font-bold border flex items-center transition-colors whitespace-nowrap ${
                  scholarship.isFavorite
                    ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                }`}
              >
                <Heart size={14} className={`mr-1.5 ${scholarship.isFavorite ? 'fill-rose-400 text-rose-400' : ''}`} />
                {scholarship.isFavorite ? 'Favorited' : 'Favorite'}
              </button>
              <button
                type="button"
                onClick={() => onUpdateField(scholarship.id, 'status', 'Application Submitted')}
                disabled={status === 'Application Submitted'}
                className="px-3.5 py-2.5 rounded-lg text-xs font-bold bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                {status === 'Application Submitted' ? 'Marked Applied' : 'Mark as Applied'}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onSaveScholarship(scholarship, 'Saved')}
              className="px-4 py-2.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center transition-colors whitespace-nowrap shadow-lg shadow-emerald-600/20"
            >
              <Bookmark size={14} className="mr-1.5" /> Save to Tracker
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveSection('chat')}
            className={`px-3.5 py-2.5 rounded-lg text-xs font-bold border inline-flex items-center transition-colors whitespace-nowrap ${
              activeSection === 'chat'
                ? 'bg-indigo-600/25 border-indigo-500/50 text-indigo-200'
                : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <MessageSquare size={14} className="mr-1.5 text-indigo-400" /> Guide Chat
          </button>

          {officialHref && (
            <a
              href={officialHref}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2.5 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white inline-flex items-center transition-colors whitespace-nowrap"
            >
              Official Application Link <ExternalLink size={14} className="ml-1.5" />
            </a>
          )}
        </div>
      </div>

      {/* Section Switcher (Overview | Umbrella Sub-Programs | Application Guide Chat) */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900 border border-slate-800 rounded-xl p-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveSection('overview')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
              activeSection === 'overview'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
            }`}
          >
            Overview & 11-Criteria Audit
          </button>
          {umbrellaMeta && (
            <button
              type="button"
              onClick={() => setActiveSection('programs')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap tabular-nums inline-flex items-center gap-1.5 ${
                activeSection === 'programs'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Globe size={13} />
              All {umbrellaMeta.shortLabel} ({umbrellaMeta.count})
            </button>
          )}
          <button
            type="button"
            onClick={() => setActiveSection('chat')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
              activeSection === 'chat'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-slate-800'
            }`}
          >
            <MessageSquare size={13} />
            Application Guide Chat
          </button>
        </div>
        <span className="text-[11px] text-slate-400 px-2 hidden lg:inline">
          {activeSection === 'chat'
            ? 'Upload PDFs or screenshots for step-by-step application help'
            : umbrellaMeta
              ? 'Compare MOI rules, deadlines & selection weighting per track'
              : 'Chat with your guide to prepare documents & portal forms'}
        </span>
      </div>

      {activeSection === 'chat' ? (
        <ScholarshipAppChatbot
          key={scholarship.id || scholarship.name}
          scholarship={scholarship}
          vaultProfile={vaultProfile}
          onSendMessage={onSendAppChatMessage}
          onGoToVault={onGoToVault}
          onAddTasksToChecklist={onAddTasksToChecklist}
        />
      ) : activeSection === 'programs' && umbrellaMeta ? (
        <MatchedProgramsExplorer
          scopeUmbrellaKey={umbrellaMeta.key}
          scopeUmbrellaName={scholarship.name}
          vaultProfile={vaultProfile}
          savedScholarships={savedScholarships}
          targetUniversities={targetUniversities}
          onSaveProgram={(record, stage) => onSaveScholarship(record, stage)}
          onAddProgramToCrm={onAddProgramToCrm}
          onRunDeepResearch={onRunDeepResearch}
          deepResearchState={deepResearchState}
          isRunningDeepResearch={isRunningDeepResearch}
          compactHeader
          onGoToVault={onGoToVault}
        />
      ) : (
        <>

      {/* Verification & Accuracy Notice */}
      <div className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
        scholarship.grounded === false
          ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
          : 'bg-slate-900 border-slate-800 text-slate-300'
      }`}>
        <div className="flex items-start gap-2.5">
          {scholarship.grounded === false ? (
            <AlertTriangle size={16} className="text-amber-400 shrink-0 mt-0.5" />
          ) : (
            <ShieldCheck size={16} className="text-emerald-400 shrink-0 mt-0.5" />
          )}
          <p className="leading-relaxed">
            {scholarship.grounded === false && !scholarship.registryVerified
              ? 'This entry was added manually or generated without live portal grounding. Confirm all dates, funding figures, and eligibility criteria directly on the official provider page before applying.'
              : scholarship.registryVerified
                ? 'Core programme rules and official URL are verified from ScholarBridge’s Official Scholarship Registry. Always double-check current intake closing dates on the official portal, as match scores are advisory only.'
                : 'Information is cross-checked against official sources via Search Grounding. Match classifications are advisory indicators only and do not guarantee admission or scholarship award.'}
          </p>
        </div>
        <span className={`px-2.5 py-1 rounded-md border font-semibold whitespace-nowrap shrink-0 ${deadlineStyle}`}>
          Cycle: {scholarship.deadlineStatus || 'Check Official Site'}
        </span>
      </div>

      {/* Match Classification & 11-Point Eligibility Breakdown */}
      {hasMatchAnalysis && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold ${classificationStyle.badge}`}>
                {classificationStyle.icon}
                {classification}
              </span>
              {typeof scholarship.matchPercentage === 'number' && (
                <span className="text-sm font-bold text-slate-200 tabular-nums">
                  {scholarship.matchPercentage}% Profile Relevance
                </span>
              )}
            </div>
            <span className="text-xs text-slate-400">Evaluated across 11 eligibility criteria</span>
          </div>

          {scholarship.whyItMatches && (
            <p className="text-sm text-slate-300 leading-relaxed">{scholarship.whyItMatches}</p>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-4 space-y-2">
              <h4 className="text-xs font-bold uppercase text-emerald-400 flex items-center">
                <CheckCircle size={14} className="mr-1.5" /> Requirements Satisfied
              </h4>
              {scholarship.satisfiedRequirements?.length > 0 ? (
                <ul className="space-y-1.5 text-xs text-slate-300">
                  {scholarship.satisfiedRequirements.map((item, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle size={12} className="text-emerald-400 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-slate-500">No criteria fully verified yet.</p>
              )}
            </div>

            <div className="bg-slate-950 border border-slate-800 rounded-lg p-4 space-y-2">
              <h4 className="text-xs font-bold uppercase text-amber-400 flex items-center">
                <AlertTriangle size={14} className="mr-1.5" /> Uncertain / Needs Verification
              </h4>
              {scholarship.uncertainRequirements?.length > 0 ? (
                <ul className="space-y-1.5 text-xs text-slate-300">
                  {scholarship.uncertainRequirements.map((item, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <AlertTriangle size={12} className="text-amber-400 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-slate-500">All assessed rules were confirmed against your profile.</p>
              )}
            </div>

            {scholarship.unmetRequirements?.length > 0 && (
              <div className="bg-rose-500/5 border border-rose-500/30 rounded-lg p-4 space-y-2">
                <h4 className="text-xs font-bold uppercase text-rose-400 flex items-center">
                  <XCircle size={14} className="mr-1.5" /> Unmet Mandatory Requirements
                </h4>
                <ul className="space-y-1.5 text-xs text-rose-200">
                  {scholarship.unmetRequirements.map((item, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <XCircle size={12} className="text-rose-400 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {scholarship.additionalInfoNeeded?.length > 0 && (
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-4 space-y-2">
                <h4 className="text-xs font-bold uppercase text-indigo-300 flex items-center">
                  <FileText size={14} className="mr-1.5" /> Additional Information Needed
                </h4>
                <ul className="space-y-1.5 text-xs text-slate-300">
                  {scholarship.additionalInfoNeeded.map((item, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="text-indigo-400">·</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {Array.isArray(scholarship.criteriaEvaluation) && scholarship.criteriaEvaluation.length > 0 && (
            <div className="pt-4 border-t border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-300">
                  11-Criteria Counselor Audit
                </h4>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {scholarship.criteriaEvaluation.filter((c) => c.status === 'Met').length} Met ·{' '}
                  {scholarship.criteriaEvaluation.filter((c) => c.status === 'Needs Confirmation').length} To Confirm ·{' '}
                  {scholarship.criteriaEvaluation.filter((c) => c.status === 'Not Met').length} Not Met
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {scholarship.criteriaEvaluation.map((entry, idx) => {
                  const statusTone =
                    entry.status === 'Met'
                      ? 'text-emerald-300'
                      : entry.status === 'Not Met'
                        ? 'text-rose-300'
                        : 'text-amber-300';
                  return (
                    <div
                      key={idx}
                      className="bg-slate-950 border border-slate-800 rounded-lg p-3 space-y-1 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-200">{entry.criterion}</span>
                        <span className={`font-bold whitespace-nowrap shrink-0 ${statusTone}`}>
                          {entry.status}
                        </span>
                      </div>
                      <p className="text-slate-400 leading-relaxed">{entry.detail}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Main 2-Column Dossier Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Overview & Eligibility Criteria */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-slate-100 flex items-center">
                <BookOpen size={18} className="mr-2 text-indigo-400" /> Overview & Eligibility Rules
              </h3>
              <VerificationBadge verified={Boolean(scholarship.verificationMap?.eligibility)} />
            </div>

            {scholarship.overview && (
              <p className="text-sm text-slate-300 leading-relaxed">{scholarship.overview}</p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-1">
                <p className="font-bold text-slate-400 uppercase text-[10px]">Host University / Organization</p>
                <p className="text-slate-200">{scholarship.provider || 'Unknown — verify on official site'}</p>
              </div>
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-1">
                <p className="font-bold text-slate-400 uppercase text-[10px]">Eligible Nationalities</p>
                <p className="text-slate-200">{scholarship.eligibleNationalities || 'Unknown — verify on official site'}</p>
              </div>
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-1">
                <p className="font-bold text-slate-400 uppercase text-[10px]">Eligible Academic Backgrounds</p>
                <p className="text-slate-200">
                  {scholarship.eligibleAcademicBackgrounds ||
                    (scholarship.eligibleDisciplines?.length > 0
                      ? scholarship.eligibleDisciplines.join(', ')
                      : 'Unknown — verify on official site')}
                </p>
              </div>
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-1">
                <p className="font-bold text-slate-400 uppercase text-[10px]">Academic & GPA Requirements</p>
                <p className="text-slate-200">{scholarship.academicRequirements || 'Unknown — verify on official site'}</p>
              </div>
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-1">
                <p className="font-bold text-slate-400 uppercase text-[10px]">Language Requirements</p>
                <p className="text-slate-200">{scholarship.languageRequirements || 'Unknown — verify on official site'}</p>
              </div>
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-1">
                <p className="font-bold text-slate-400 uppercase text-[10px]">Age & Graduation Rules</p>
                <p className="text-slate-200">{scholarship.ageOrGraduationNotes || 'Not specified — verify on official site'}</p>
              </div>
            </div>
          </div>

          {/* Funding Benefits */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-slate-100 flex items-center">
                <Award size={18} className="mr-2 text-emerald-400" /> Funding Benefits
              </h3>
              <VerificationBadge verified={Boolean(scholarship.verificationMap?.funding)} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-1">
                <p className="font-bold text-slate-400 uppercase text-[10px]">Funding Coverage</p>
                <p className="text-emerald-300 font-bold text-sm">{scholarship.fundingCoverage || scholarship.amount || 'Check Official Site'}</p>
              </div>
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-1">
                <p className="font-bold text-slate-400 uppercase text-[10px]">Tuition Fee Coverage</p>
                <p className="text-slate-200">{scholarship.tuitionCoverage || 'Unknown — verify on official site'}</p>
              </div>
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-1">
                <p className="font-bold text-slate-400 uppercase text-[10px]">Monthly Stipend</p>
                <p className="text-slate-200 tabular-nums">{scholarship.monthlyStipend || 'Unknown — verify on official site'}</p>
              </div>
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-1">
                <p className="font-bold text-slate-400 uppercase text-[10px]">Travel & Accommodation Support</p>
                <p className="text-slate-200">{scholarship.travelAccommodation || 'Unknown — verify on official site'}</p>
              </div>
            </div>
          </div>

          {/* Required Documents & Application Procedure */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-5">
            <h3 className="font-bold text-base text-slate-100 flex items-center">
              <FileText size={18} className="mr-2 text-indigo-400" /> Required Documents & Application Procedure
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase text-slate-400">Official Required Documents</h4>
                {scholarship.requiredDocuments?.length > 0 ? (
                  <ul className="space-y-2 text-xs text-slate-300">
                    {scholarship.requiredDocuments.map((docItem, idx) => (
                      <li key={idx} className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 flex items-start gap-2">
                        <span className="text-indigo-400 font-bold tabular-nums">{idx + 1}.</span>
                        <span>{docItem}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-500">Check official application portal for exact document requirements.</p>
                )}
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase text-slate-400">Application Procedure</h4>
                {scholarship.applicationProcedure?.length > 0 ? (
                  <ol className="space-y-2 text-xs text-slate-300">
                    {scholarship.applicationProcedure.map((step, idx) => (
                      <li key={idx} className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 flex items-start gap-2">
                        <span className="text-emerald-400 font-bold tabular-nums">{idx + 1}.</span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="text-xs text-slate-500">Follow instructions on the official application portal.</p>
                )}
              </div>
            </div>
          </div>

          {/* AI Readiness & Personalized Document Checklist */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-base text-slate-100 flex items-center">
                  <Sparkles size={18} className="mr-2 text-indigo-400" /> AI Readiness & Personalized Checklist
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Analyzes your Document Vault to highlight missing qualifications and build a custom submission checklist.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onGenerateReadiness(scholarship)}
                disabled={isGeneratingReadiness}
                className="px-4 py-2 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white flex items-center justify-center disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {isGeneratingReadiness ? <Loader2 size={14} className="mr-1.5 animate-spin" /> : <Sparkles size={14} className="mr-1.5" />}
                {isGeneratingReadiness ? 'Analyzing Profile...' : checklist.length > 0 ? 'Refresh AI Checklist' : 'Generate AI Readiness'}
              </button>
            </div>

            {readinessError && (
              <div className="bg-rose-500/10 border border-rose-500/30 text-rose-300 rounded-lg p-3 text-xs">
                {readinessError}
              </div>
            )}

            {scholarship.aiReadinessAdvice?.eligibilityExplanation && (
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-4 space-y-3 text-xs">
                <p className="text-slate-200 leading-relaxed">{scholarship.aiReadinessAdvice.eligibilityExplanation}</p>
                {scholarship.aiReadinessAdvice.missingQualifications?.length > 0 && (
                  <div>
                    <p className="font-bold text-amber-300 mb-1">Gaps & Items to Confirm:</p>
                    <ul className="space-y-1 text-slate-300">
                      {scholarship.aiReadinessAdvice.missingQualifications.map((gap, i) => (
                        <li key={i}>· {gap}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {scholarship.aiReadinessAdvice.readinessTips?.length > 0 && (
                  <div>
                    <p className="font-bold text-emerald-300 mb-1">Readiness Improvements:</p>
                    <ul className="space-y-1 text-slate-300">
                      {scholarship.aiReadinessAdvice.readinessTips.map((tip, i) => (
                        <li key={i}>· {tip}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {checklist.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="font-semibold text-slate-300">Application Document Checklist</span>
                  <span className="tabular-nums">
                    {checklist.filter((c) => c.completed).length} / {checklist.length} completed
                  </span>
                </div>
                <div className="space-y-2">
                  {checklist.map((item) => (
                    <label
                      key={item.id}
                      className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                        item.completed
                          ? 'bg-emerald-500/5 border-emerald-500/30 text-slate-400'
                          : 'bg-slate-950 border-slate-800 text-slate-200 hover:border-slate-700'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(item.completed)}
                        onChange={() => handleToggleChecklistItem(item.id)}
                        className="mt-0.5 accent-indigo-500"
                      />
                      <div className="text-xs flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className={`font-semibold ${item.completed ? 'line-through text-slate-500' : 'text-slate-200'}`}>
                            {item.label} {item.required && <span className="text-indigo-400 font-normal">· Required</span>}
                          </p>
                          {item.dueDate && (
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold tabular-nums shrink-0 ${
                              item.completed
                                ? 'bg-slate-900 border-slate-700 text-slate-500'
                                : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                            }`}>
                              <Calendar size={10} /> Due {item.dueDate}
                            </span>
                          )}
                        </div>
                        {item.notes && <p className="text-slate-400 mt-0.5">{item.notes}</p>}
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Dates, Sources, Tracker & Portal Reference */}
        <div className="space-y-6">
          {/* Timeline & Deadlines */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-100 flex items-center">
                <Calendar size={16} className="mr-2 text-indigo-400" /> Application Timeline
              </h3>
              <VerificationBadge verified={Boolean(scholarship.verificationMap?.deadline)} />
            </div>
            <div className="space-y-3 text-xs">
              <div className="flex justify-between items-center py-2 border-b border-slate-800">
                <span className="text-slate-400">Opening Date</span>
                <span className="font-semibold text-slate-200 tabular-nums">{scholarship.openingDate || 'Unknown — verify on site'}</span>
              </div>
              <div className="flex justify-between items-center py-2 border-b border-slate-800">
                <span className="text-slate-400">Closing Deadline</span>
                <span className="font-semibold text-amber-300 tabular-nums">{scholarship.closingDate || scholarship.resultDate || 'Unknown — verify on site'}</span>
              </div>
              <div className="flex justify-between items-center py-1">
                <span className="text-slate-400">Reminder Status</span>
                <span className="font-semibold text-slate-200 inline-flex items-center gap-1 tabular-nums">
                  <Clock size={12} className="text-indigo-400" /> {reminder.label}
                </span>
              </div>
            </div>
          </div>

          {/* Original Information Sources */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-100 flex items-center">
                <Globe size={16} className="mr-2 text-indigo-400" /> Verified Sources
              </h3>
              <VerificationBadge verified={Boolean(scholarship.verificationMap?.sourceUrl)} />
            </div>
            {scholarship.sourceLinks?.length > 0 || officialHref ? (
              <div className="space-y-2">
                {(scholarship.sourceLinks?.length > 0 ? scholarship.sourceLinks : [officialHref]).map((url, idx) => (
                  <a
                    key={`${url}-${idx}`}
                    href={normalizeExternalUrl(url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 bg-slate-950 border border-slate-800 hover:border-indigo-500/50 rounded-lg px-3 py-2 text-xs text-indigo-300 transition-colors"
                  >
                    <span className="truncate">{url}</span>
                    <ExternalLink size={12} className="shrink-0" />
                  </a>
                ))}
              </div>
            ) : (
              <p className="text-xs text-amber-300">No direct source URL recorded yet—verify via provider name.</p>
            )}
          </div>

          {/* Saved Application Tracker & Portal Credentials */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="font-bold text-sm text-slate-100 flex items-center">
              <LinkIcon size={16} className="mr-2 text-indigo-400" /> Application Tracker & Portal
            </h3>

            {!isSaved ? (
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-4 space-y-3 text-xs">
                <p className="text-slate-300 leading-relaxed">
                  Save this scholarship to organize stages, set deadline reminders, and store your portal reference.
                </p>
                <button
                  type="button"
                  onClick={() => onSaveScholarship(scholarship, 'Saved')}
                  className="w-full py-2.5 rounded-lg font-bold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center transition-colors"
                >
                  <Bookmark size={14} className="mr-1.5" /> Save to My Tracker
                </button>
              </div>
            ) : (
              <div className="space-y-3.5 text-xs">
                <div>
                  <label className="text-[10px] text-slate-500 uppercase font-bold mb-1 block">Application Stage</label>
                  <select
                    value={status}
                    onChange={(e) => onUpdateField(scholarship.id, 'status', e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 text-slate-200 rounded-lg p-2 outline-none focus:border-indigo-500 cursor-pointer font-semibold"
                  >
                    {SCHOLARSHIP_STATUSES.map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[10px] text-slate-500 uppercase font-bold mb-1 block">Tracked Deadline Date</label>
                  <input
                    type="date"
                    value={scholarship.resultDate || ''}
                    onChange={(e) => onUpdateField(scholarship.id, 'resultDate', e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-slate-200 focus:border-indigo-500 outline-none tabular-nums"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[10px] text-slate-500 uppercase font-bold">Portal URL</label>
                    {normalizeExternalUrl(scholarship.portalUrl) && (
                      <a
                        href={normalizeExternalUrl(scholarship.portalUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-semibold text-indigo-400 hover:text-indigo-300 inline-flex items-center"
                      >
                        Open Portal <ExternalLink size={11} className="ml-1" />
                      </a>
                    )}
                  </div>
                  <input
                    type="text"
                    value={scholarship.portalUrl || ''}
                    onChange={(e) => onUpdateField(scholarship.id, 'portalUrl', e.target.value)}
                    placeholder="https://..."
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-indigo-300 focus:border-indigo-500 outline-none"
                  />
                </div>

                <div>
                  <label className="text-[10px] text-slate-500 uppercase font-bold mb-1 block">Username / Applicant ID</label>
                  <input
                    type="text"
                    value={scholarship.username || ''}
                    onChange={(e) => onUpdateField(scholarship.id, 'username', e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-slate-200 focus:border-indigo-500 outline-none font-mono"
                  />
                </div>

                <div>
                  <label className="text-[10px] text-slate-500 uppercase font-bold mb-1 block">Portal Password (Optional)</label>
                  <div className="flex items-center bg-slate-950 rounded-lg border border-slate-700 overflow-hidden focus-within:border-indigo-500">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={scholarship.password || ''}
                      onChange={(e) => onUpdateField(scholarship.id, 'password', e.target.value)}
                      placeholder="Optional — leave blank if using a password manager"
                      className="w-full bg-transparent p-2 text-slate-200 outline-none font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((p) => !p)}
                      aria-label="Toggle password visibility"
                      className="px-3 text-slate-400 hover:text-white"
                    >
                      {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">Optional — stored with your account data for convenience. Leave blank to use a password manager instead.</p>
                </div>

                <div className="pt-3 border-t border-slate-800">
                  {confirmDelete ? (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-rose-300 font-semibold">Delete scholarship?</span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => onDeleteScholarship(scholarship.id)}
                          className="px-3 py-1.5 rounded-lg font-bold bg-rose-600 hover:bg-rose-500 text-white"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          className="px-3 py-1.5 rounded-lg font-bold bg-slate-800 hover:bg-slate-700 text-slate-300"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="w-full py-2 rounded-lg font-bold bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 flex items-center justify-center"
                    >
                      <Trash2 size={14} className="mr-1.5" /> Remove from Tracker
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
        </>
      )}
    </div>
  );
}
