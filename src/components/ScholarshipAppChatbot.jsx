import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle, Calendar, CheckCircle, ClipboardCheck, Copy, FileText,
  Image as ImageIcon, ListPlus, Loader2, MessageSquare, Paperclip, RotateCcw,
  Send, Sparkles, UploadCloud, X, Compass, FileCheck2, MonitorCheck, Trophy, ShieldCheck
} from 'lucide-react';
import { normalizeScholarshipStatus } from '../utils/scholarships';

const MAX_FILES = 3;
const MAX_FILE_BYTES = 8 * 1024 * 1024;
const ALLOWED_MIME = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

const CHAT_STORAGE_PREFIX = 'scholarbridge_app_chat_v1_';

function makeStorageKey(scholarship) {
  const base = String(scholarship?.id || scholarship?.name || 'default')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return `${CHAT_STORAGE_PREFIX}${base || 'default'}`;
}

function formatFileSize(bytes = 0) {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function createMessageMeta(prefix) {
  const ts = Date.now();
  return {
    id: `${prefix}_${ts}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: ts,
  };
}

function loadStoredMessages(storageKey) {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(-40) : [];
  } catch {
    return [];
  }
}

function persistMessages(storageKey, messages) {
  try {
    const lightweight = messages.slice(-40).map((m) => ({
      id: m.id,
      role: m.role,
      text: m.text,
      timestamp: m.timestamp,
      modelUsed: m.modelUsed,
      suggestedTasks: Array.isArray(m.suggestedTasks) ? m.suggestedTasks : [],
      taskDecision: m.taskDecision || null,
      attachments: Array.isArray(m.attachments)
        ? m.attachments.map((f) => ({
            name: f.name,
            mimeType: f.mimeType,
            sizeBytes: f.sizeBytes,
          }))
        : [],
    }));
    localStorage.setItem(storageKey, JSON.stringify(lightweight));
  } catch {
    // Ignore storage quota issues
  }
}

function getDefaultDueDate(offsetDays = 2, closingDateRaw = '') {
  const base = new Date();
  base.setHours(12, 0, 0, 0);
  base.setDate(base.getDate() + offsetDays);
  let targetMs = base.getTime();
  if (typeof closingDateRaw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(closingDateRaw.trim())) {
    const closeMs = Date.parse(`${closingDateRaw.trim()}T12:00:00`);
    const todayMs = Date.now();
    if (!Number.isNaN(closeMs) && closeMs > todayMs && targetMs > closeMs) {
      targetMs = closeMs;
    }
  }
  return new Date(targetMs).toISOString().slice(0, 10);
}

function extractActionStepsFromText(text, scholarship) {
  const source = String(text || '');
  const sectionMatch = source.match(/(?:critical\s+next\s+action\s+steps|next\s+action\s+steps|next\s+steps|action\s+plan|immediate\s+steps)[\s\S]*/i);
  if (!sectionMatch) return [];

  const lines = sectionMatch[0].split('\n').slice(1);
  const extracted = [];
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^#{1,4}\s+/.test(line) && extracted.length > 0) break;
    if (/^---+$/.test(line) && extracted.length > 0) break;
    const match = line.match(/^\d+[.)]\s+(.*)$/);
    if (!match) continue;
    const body = match[1].trim();
    const boldMatch = body.match(/^\*\*([^*]+)\*\*:?\s*(.*)$/);
    const rawTitle = boldMatch ? boldMatch[1].replace(/:$/, '').trim() : body.split(/[:.—–-]/)[0].trim();
    const rawDetail = boldMatch ? boldMatch[2].trim() : body;
    const title = rawTitle.replace(/\*/g, '').slice(0, 100);
    const detail = rawDetail.replace(/\*/g, '').slice(0, 220);
    if (!title) continue;
    extracted.push({
      title,
      detail,
      dueDate: getDefaultDueDate((extracted.length + 1) * 2, scholarship?.closingDate || scholarship?.resultDate || ''),
    });
    if (extracted.length >= 5) break;
  }
  return extracted;
}

function TaskSuggestionCard({ tasks, decision, onConfirm, onSkip, onReopen }) {
  const [selectedMap, setSelectedMap] = useState(() =>
    tasks.reduce((acc, _t, idx) => ({ ...acc, [idx]: true }), {})
  );
  const [dateMap, setDateMap] = useState(() =>
    tasks.reduce((acc, t, idx) => ({ ...acc, [idx]: t.dueDate || '' }), {})
  );

  if (decision?.status === 'added') {
    return (
      <div className="mt-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
        <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
          <CheckCircle size={13} className="shrink-0" />
          Added {decision.count || tasks.length} task{(decision.count || tasks.length) === 1 ? '' : 's'} with deadlines to your Task List & Streak
        </span>
      </div>
    );
  }

  if (decision?.status === 'skipped') {
    return (
      <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500">
        <span>Skipped adding these action steps.</span>
        <button
          type="button"
          onClick={onReopen}
          className="text-indigo-400 hover:text-indigo-300 font-semibold"
        >
          Add later
        </button>
      </div>
    );
  }

  const chosenTasks = tasks
    .map((task, idx) => ({
      ...task,
      dueDate: dateMap[idx] || task.dueDate || '',
      _selected: Boolean(selectedMap[idx]),
    }))
    .filter((t) => t._selected)
    .map((t) => ({ title: t.title, detail: t.detail, dueDate: t.dueDate }));

  return (
    <div className="mt-3 rounded-xl bg-slate-900 border border-indigo-500/35 p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-bold text-indigo-200 inline-flex items-center gap-1.5">
          <ListPlus size={14} className="text-indigo-400 shrink-0" />
          Add these action steps to your Task List & Streak?
        </p>
        <span className="text-[10px] text-slate-400">Pick steps & confirm deadlines</span>
      </div>

      <div className="space-y-2">
        {tasks.map((task, idx) => {
          const checked = Boolean(selectedMap[idx]);
          return (
            <div
              key={`${task.title}_${idx}`}
              className={`rounded-lg border p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors ${
                checked ? 'bg-slate-950 border-slate-700' : 'bg-slate-950/50 border-slate-800 opacity-65'
              }`}
            >
              <label className="flex items-start gap-2.5 min-w-0 flex-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => setSelectedMap((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                  className="mt-0.5 accent-indigo-500 shrink-0"
                />
                <div className="min-w-0 text-[11px]">
                  <p className="font-semibold text-slate-100 leading-snug">{task.title}</p>
                  {task.detail && (
                    <p className="text-slate-400 mt-0.5 line-clamp-2 leading-snug">{task.detail}</p>
                  )}
                </div>
              </label>

              <div className="flex items-center gap-1.5 shrink-0 pl-6 sm:pl-0">
                <Calendar size={12} className="text-slate-400 shrink-0" />
                <input
                  type="date"
                  value={dateMap[idx] || ''}
                  onChange={(e) => setDateMap((prev) => ({ ...prev, [idx]: e.target.value }))}
                  className="bg-slate-900 border border-slate-700 rounded-md px-2 py-1 text-[11px] text-slate-200 focus:border-indigo-500 outline-none tabular-nums"
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onSkip}
          className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
        >
          No, Skip
        </button>
        <button
          type="button"
          disabled={chosenTasks.length === 0}
          onClick={() => onConfirm(chosenTasks)}
          className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center gap-1 disabled:opacity-50 transition-colors"
        >
          <CheckCircle size={12} />
          Yes, Add Selected ({chosenTasks.length})
        </button>
      </div>
    </div>
  );
}

function readFileAsAttachment(file) {
  return new Promise((resolve, reject) => {
    const rawMime = String(file.type || '').toLowerCase();
    const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
    if (!ALLOWED_MIME.has(mimeType)) {
      reject(new Error(`"${file.name}" is not supported. Upload a PDF, PNG, JPG, or WebP file.`));
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      reject(new Error(`"${file.name}" exceeds the 8 MB limit (${formatFileSize(file.size)}).`));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      const base64 = commaIdx !== -1 ? result.slice(commaIdx + 1) : result;
      resolve({
        id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: file.name,
        mimeType,
        sizeBytes: file.size,
        data: base64,
        previewUrl: mimeType.startsWith('image/') ? result : null,
      });
    };
    reader.onerror = () => reject(new Error(`Could not read "${file.name}".`));
    reader.readAsDataURL(file);
  });
}

function renderInlineFormatted(text) {
  const parts = String(text || '').split(/(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-100">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && !part.startsWith('**') && part.length > 2) {
      return (
        <em key={idx} className="italic text-slate-100">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-indigo-200 font-mono text-[12px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedMessage({ text }) {
  const lines = String(text || '').split('\n');
  const blocks = [];
  let listItems = [];
  let listType = null;

  const flushList = () => {
    if (listItems.length > 0) {
      blocks.push({ type: listType, items: listItems });
      listItems = [];
      listType = null;
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushList();
      continue;
    }
    const bulletMatch = trimmed.match(/^[-*•]\s+(.*)$/);
    const orderedMatch = trimmed.match(/^\d+[.)]\s+(.*)$/);
    const headingMatch = trimmed.match(/^#{1,4}\s+(.*)$/);

    if (headingMatch) {
      flushList();
      blocks.push({ type: 'heading', content: headingMatch[1] });
    } else if (bulletMatch) {
      if (listType !== 'ul') flushList();
      listType = 'ul';
      listItems.push(bulletMatch[1]);
    } else if (orderedMatch) {
      if (listType !== 'ol') flushList();
      listType = 'ol';
      listItems.push(orderedMatch[1]);
    } else {
      flushList();
      blocks.push({ type: 'p', content: trimmed });
    }
  }
  flushList();

  return (
    <div className="space-y-2 text-[13px] leading-relaxed text-slate-200">
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          return (
            <h4 key={idx} className="text-sm font-bold text-slate-100 pt-1">
              {renderInlineFormatted(block.content)}
            </h4>
          );
        }
        if (block.type === 'ul') {
          return (
            <ul key={idx} className="list-disc pl-5 space-y-1 text-slate-200">
              {block.items.map((item, i) => (
                <li key={i}>{renderInlineFormatted(item)}</li>
              ))}
            </ul>
          );
        }
        if (block.type === 'ol') {
          return (
            <ol key={idx} className="list-decimal pl-5 space-y-1 text-slate-200">
              {block.items.map((item, i) => (
                <li key={i}>{renderInlineFormatted(item)}</li>
              ))}
            </ol>
          );
        }
        return <p key={idx}>{renderInlineFormatted(block.content)}</p>;
      })}
    </div>
  );
}

const APPLICATION_STAGES = [
  {
    id: 'eligibility',
    label: '1. Eligibility & Track',
    icon: Compass,
    promptFor: (name) =>
      `Audit my profile eligibility for ${name}, tell me which specific track or option fits me best, and list anything risky or uncertain I must confirm first.`,
  },
  {
    id: 'documents',
    label: '2. Documents & Review',
    icon: FileCheck2,
    promptFor: (name) =>
      `List every document I need to prepare for ${name} in priority order, explain how to make each one strong with my profile, and tell me what PDFs I should upload here for your review.`,
  },
  {
    id: 'portal',
    label: '3. Portal & Forms',
    icon: MonitorCheck,
    promptFor: (name) =>
      `Guide me step-by-step through completing the ${name} online application portal, common mistakes applicants make, and what screenshots I can share if I get stuck.`,
  },
  {
    id: 'submit',
    label: '4. Submit & Interview',
    icon: Trophy,
    promptFor: (name) =>
      `Give me a final pre-submission checklist for ${name} plus likely interview or selection questions and strong talking points based on my background.`,
  },
];

export default function ScholarshipAppChatbot({
  scholarship,
  vaultProfile = {},
  onSendMessage,
  onGoToVault,
  onAddTasksToChecklist,
}) {
  const storageKey = useMemo(() => makeStorageKey(scholarship), [scholarship]);
  const [messages, setMessages] = useState(() => loadStoredMessages(storageKey));
  const [input, setInput] = useState('');
  const [queuedFiles, setQueuedFiles] = useState([]);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [activeStage, setActiveStage] = useState(null);

  const fileInputRef = useRef(null);
  const endOfChatRef = useRef(null);

  const checklist = Array.isArray(scholarship?.checklistItems) ? scholarship.checklistItems : [];
  const completedCount = checklist.filter((i) => i.completed).length;
  const status = normalizeScholarshipStatus(scholarship?.status);

  const quickPrompts = useMemo(() => {
    const name = scholarship?.name || 'this scholarship';
    return [
      {
        title: 'Full step-by-step roadmap',
        subtitle: 'Timeline, rules & exact next actions',
        prompt: `Walk me step-by-step through the entire ${name} application process from today until submission, customized to my Document Vault profile.`,
      },
      {
        title: 'Review my CV or transcript',
        subtitle: 'Upload PDF and get honest feedback',
        prompt: `I want you to check whether my academic background, grades, and experience are competitive for ${name}. Tell me what I should improve or highlight if I upload my CV or transcript PDF.`,
      },
      {
        title: 'Structure my SOP / Motivation Letter',
        subtitle: 'Outline tailored to selection criteria',
        prompt: `Build a winning section-by-section outline for my Motivation Letter / SOP for ${name}, tied to my exact qualifications and target field.`,
      },
      {
        title: 'Check MOI / English rules',
        subtitle: 'Confirm waivers & backup plan',
        prompt: `Explain the English language and MOI rules for ${name} given my current English status (${vaultProfile?.englishTestType || 'Not Taken Yet'}), and give me a concrete backup plan.`,
      },
    ];
  }, [scholarship?.name, vaultProfile?.englishTestType]);

  const scrollToBottom = () => {
    requestAnimationFrame(() => {
      endOfChatRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    });
  };

  const addFiles = async (fileList) => {
    const incoming = Array.from(fileList || []);
    if (incoming.length === 0) return;
    setError('');

    const remainingSlots = MAX_FILES - queuedFiles.length;
    if (remainingSlots <= 0) {
      setError(`You can attach up to ${MAX_FILES} files per message.`);
      return;
    }

    const toProcess = incoming.slice(0, remainingSlots);
    const skippedCount = incoming.length - toProcess.length;

    const loaded = [];
    const errors = [];
    for (const file of toProcess) {
      try {
        const parsed = await readFileAsAttachment(file);
        loaded.push(parsed);
      } catch (err) {
        errors.push(err.message);
      }
    }

    if (loaded.length > 0) {
      setQueuedFiles((prev) => [...prev, ...loaded]);
    }
    if (errors.length > 0) {
      setError(errors[0]);
    } else if (skippedCount > 0) {
      setError(`Only the first ${remainingSlots} file(s) were added (max ${MAX_FILES} per message).`);
    }
  };

  const handleRemoveQueuedFile = (fileId) => {
    setQueuedFiles((prev) => prev.filter((f) => f.id !== fileId));
  };

  const handlePaste = (e) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imageFiles = items
      .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
      .map((item) => item.getAsFile())
      .filter(Boolean);
    if (imageFiles.length > 0) {
      e.preventDefault();
      addFiles(imageFiles);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer?.files?.length > 0) {
      addFiles(e.dataTransfer.files);
    }
  };

  const sendChatMessage = async (overrideText = null) => {
    const textToSend = (overrideText !== null ? overrideText : input).trim();
    const filesToSend = overrideText !== null ? [] : queuedFiles;

    if ((!textToSend && filesToSend.length === 0) || isSending) return;
    if (!onSendMessage) {
      setError('Chat service is not connected yet. Please refresh the page.');
      return;
    }

    setError('');
    setConfirmClear(false);

    const userMeta = createMessageMeta('u');
    const userMessage = {
      id: userMeta.id,
      role: 'user',
      text: textToSend || (filesToSend.length === 1
        ? `Please review the attached file: ${filesToSend[0].name}`
        : `Please review these ${filesToSend.length} attached files.`),
      timestamp: userMeta.timestamp,
      attachments: filesToSend.map((f) => ({
        name: f.name,
        mimeType: f.mimeType,
        sizeBytes: f.sizeBytes,
        previewUrl: f.previewUrl || null,
      })),
    };

    const nextHistory = [...messages, userMessage];
    setMessages(nextHistory);
    persistMessages(storageKey, nextHistory);
    if (overrideText === null) {
      setInput('');
      setQueuedFiles([]);
    }
    setIsSending(true);
    scrollToBottom();

    try {
      const response = await onSendMessage({
        scholarship,
        question: textToSend,
        history: messages.slice(-10).map((m) => ({
          role: m.role,
          text: m.text,
          attachments: (m.attachments || []).map((f) => ({ name: f.name })),
        })),
        attachments: filesToSend.map((f) => ({
          name: f.name,
          mimeType: f.mimeType,
          data: f.data,
        })),
      });

      const assistantMeta = createMessageMeta('a');
      const rawTasks = Array.isArray(response?.suggestedTasks) && response.suggestedTasks.length > 0
        ? response.suggestedTasks
        : extractActionStepsFromText(response?.answer || '', scholarship);
      const assistantMessage = {
        id: assistantMeta.id,
        role: 'assistant',
        text: response?.answer || 'I could not generate a response for this turn. Please try rephrasing or uploading a clearer file.',
        timestamp: assistantMeta.timestamp,
        modelUsed: response?.modelUsed || '',
        suggestedTasks: rawTasks,
        taskDecision: null,
        attachments: [],
      };

      const updated = [...nextHistory, assistantMessage];
      setMessages(updated);
      persistMessages(storageKey, updated);
      scrollToBottom();
    } catch (err) {
      setError(err?.message || 'Failed to get a reply from the Application Guide. Please retry.');
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendChatMessage();
  };

  const handleCopy = (msgId, text) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(msgId);
    setTimeout(() => setCopiedId((prev) => (prev === msgId ? null : prev)), 2000);
  };

  const handleClearChat = () => {
    setMessages([]);
    setQueuedFiles([]);
    setError('');
    setConfirmClear(false);
    setActiveStage(null);
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // ignore
    }
  };

  const updateMessageTaskDecision = (msgId, decision) => {
    setMessages((prev) => {
      const next = prev.map((m) => (m.id === msgId ? { ...m, taskDecision: decision } : m));
      persistMessages(storageKey, next);
      return next;
    });
  };

  const handleConfirmTasks = (msgId, selectedTasks) => {
    if (!selectedTasks?.length) return;
    if (onAddTasksToChecklist) {
      onAddTasksToChecklist(scholarship, selectedTasks);
    }
    updateMessageTaskDecision(msgId, { status: 'added', count: selectedTasks.length });
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDragging) setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragging(false);
      }}
      onDrop={handleDrop}
      className={`bg-slate-900 border rounded-xl overflow-hidden flex flex-col transition-colors ${
        isDragging ? 'border-indigo-400 ring-2 ring-indigo-500/30' : 'border-slate-800'
      }`}
    >
      {/* Top Guide Header */}
      <div className="p-4 sm:p-5 bg-slate-950 border-b border-slate-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="p-2.5 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 shrink-0">
              <MessageSquare size={18} />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-100 truncate">
                Application Guide — {scholarship.name}
              </h3>
              <p className="text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span>Stage: <span className="text-slate-200 font-medium">{status}</span></span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  Checklist: {checklist.length > 0 ? `${completedCount}/${checklist.length} done` : 'Not generated'}
                </span>
                <span aria-hidden="true">·</span>
                <span>Accepts PDF, PNG, JPG, WebP</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {messages.length > 0 && (
              confirmClear ? (
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-rose-300 font-semibold">Clear history?</span>
                  <button
                    type="button"
                    onClick={handleClearChat}
                    className="px-2.5 py-1.5 rounded-md text-[11px] font-bold bg-rose-600 hover:bg-rose-500 text-white"
                  >
                    Yes
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="px-2.5 py-1.5 rounded-md text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-300"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 inline-flex items-center gap-1.5 transition-colors"
                >
                  <RotateCcw size={13} /> Clear Chat
                </button>
              )
            )}
          </div>
        </div>

        {/* Live Document Vault Sync Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-slate-300">
            <span className="inline-flex items-center gap-1 font-bold text-emerald-300">
              <ShieldCheck size={13} className="text-emerald-400 shrink-0" />
              Document Vault Synced
            </span>
            <span className="text-slate-600" aria-hidden="true">|</span>
            <span>{vaultProfile?.nationality || 'No nationality'}</span>
            <span>·</span>
            <span className="tabular-nums">CGPA {vaultProfile?.cgpa || '—'}</span>
            <span>·</span>
            <span>{vaultProfile?.englishTestType || 'English pending'}{vaultProfile?.englishScore ? ` ${vaultProfile.englishScore}` : ''}</span>
            <span>·</span>
            <span className={vaultProfile?.cvSummary ? 'text-emerald-300 font-medium' : 'text-amber-300 font-medium'}>
              CV {vaultProfile?.cvSummary ? '✓' : 'missing'}
            </span>
            <span className={vaultProfile?.hasSop || vaultProfile?.sopSummary ? 'text-emerald-300 font-medium' : 'text-slate-400'}>
              SOP {vaultProfile?.hasSop || vaultProfile?.sopSummary ? '✓' : '—'}
            </span>
            <span className={vaultProfile?.hasProposal || vaultProfile?.proposalSummary ? 'text-emerald-300 font-medium' : 'text-slate-400'}>
              Proposal {vaultProfile?.hasProposal || vaultProfile?.proposalSummary ? '✓' : '—'}
            </span>
          </div>
          {onGoToVault && (
            <button
              type="button"
              onClick={onGoToVault}
              className="text-indigo-400 hover:text-indigo-300 font-bold whitespace-nowrap shrink-0"
            >
              Update Vault
            </button>
          )}
        </div>

        {/* 4-Stage Guided Application Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          {APPLICATION_STAGES.map((stage) => {
            const Icon = stage.icon;
            const isActive = activeStage === stage.id;
            return (
              <button
                key={stage.id}
                type="button"
                disabled={isSending}
                onClick={() => {
                  setActiveStage(stage.id);
                  sendChatMessage(stage.promptFor(scholarship.name));
                }}
                className={`text-left px-3 py-2.5 rounded-lg border text-xs font-semibold flex items-center gap-2 transition-colors disabled:opacity-50 ${
                  isActive
                    ? 'bg-indigo-600/20 border-indigo-500/50 text-indigo-200'
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800 hover:border-slate-700 hover:text-white'
                }`}
              >
                <Icon size={14} className={isActive ? 'text-indigo-300 shrink-0' : 'text-slate-400 shrink-0'} />
                <span className="truncate">{stage.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Chat Messages Area */}
      <div className="flex-1 min-h-[380px] max-h-[600px] overflow-y-auto p-4 sm:p-5 space-y-4 bg-slate-900/60 relative">
        {isDragging && (
          <div className="absolute inset-3 z-20 rounded-xl border-2 border-dashed border-indigo-400 bg-slate-950/90 flex flex-col items-center justify-center gap-2 pointer-events-none">
            <UploadCloud size={32} className="text-indigo-400" />
            <p className="text-sm font-bold text-indigo-200">Drop PDF or image files here</p>
            <p className="text-xs text-slate-400">Up to 3 files · 8 MB max each</p>
          </div>
        )}

        {messages.length === 0 ? (
          <div className="space-y-5 py-4">
            <div className="text-center max-w-xl mx-auto space-y-2">
              <div className="w-11 h-11 mx-auto rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-300">
                <Sparkles size={20} />
              </div>
              <h4 className="text-base font-bold text-slate-100">
                Your dedicated mentor for {scholarship.name}
              </h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                Ask any question about eligibility, deadlines, portal forms, or interviews—or upload a PDF or image
                (CV, transcript, MOI letter, official call PDF, or portal screenshot) for direct document review.
                Chat history stays saved specifically for this scholarship.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-w-3xl mx-auto">
              {quickPrompts.map((item) => (
                <button
                  key={item.title}
                  type="button"
                  disabled={isSending}
                  onClick={() => sendChatMessage(item.prompt)}
                  className="text-left p-3.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-indigo-500/40 transition-colors disabled:opacity-50"
                >
                  <p className="text-xs font-bold text-slate-100">{item.title}</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">{item.subtitle}</p>
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[90%] sm:max-w-[82%] rounded-2xl p-4 space-y-2.5 ${
                    isUser
                      ? 'bg-indigo-600 text-white rounded-br-sm'
                      : 'bg-slate-950 border border-slate-800 text-slate-200 rounded-bl-sm'
                  }`}
                >
                  {/* Attachments Preview */}
                  {Array.isArray(msg.attachments) && msg.attachments.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {msg.attachments.map((file, idx) => (
                        <div
                          key={`${msg.id}_att_${idx}`}
                          className={`rounded-lg overflow-hidden border flex items-center gap-2 ${
                            isUser
                              ? 'bg-indigo-700/70 border-indigo-400/40 text-indigo-50'
                              : 'bg-slate-900 border-slate-700 text-slate-200'
                          } ${file.previewUrl ? 'p-1.5 pr-2.5' : 'px-2.5 py-1.5'}`}
                        >
                          {file.previewUrl ? (
                            <img
                              src={file.previewUrl}
                              alt={file.name}
                              className="w-10 h-10 object-cover rounded shrink-0"
                            />
                          ) : file.mimeType === 'application/pdf' ? (
                            <FileText size={15} className="shrink-0 text-amber-200" />
                          ) : (
                            <ImageIcon size={15} className="shrink-0 text-sky-200" />
                          )}
                          <div className="min-w-0 max-w-[160px]">
                            <p className="text-[11px] font-semibold truncate">{file.name}</p>
                            {file.sizeBytes > 0 && (
                              <p className="text-[10px] opacity-80 tabular-nums">
                                {formatFileSize(file.sizeBytes)}
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {isUser ? (
                    <p className="text-[13px] leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                  ) : (
                    <>
                      <FormattedMessage text={msg.text} />
                      {(() => {
                        const tasksForMsg =
                          Array.isArray(msg.suggestedTasks) && msg.suggestedTasks.length > 0
                            ? msg.suggestedTasks
                            : extractActionStepsFromText(msg.text, scholarship);
                        if (tasksForMsg.length === 0 || !onAddTasksToChecklist) return null;
                        return (
                          <TaskSuggestionCard
                            tasks={tasksForMsg}
                            decision={msg.taskDecision}
                            onConfirm={(chosen) => handleConfirmTasks(msg.id, chosen)}
                            onSkip={() => updateMessageTaskDecision(msg.id, { status: 'skipped' })}
                            onReopen={() => updateMessageTaskDecision(msg.id, null)}
                          />
                        );
                      })()}
                    </>
                  )}

                  {!isUser && (
                    <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <ClipboardCheck size={12} className="text-emerald-400" />
                        Advisory guidance — verify final rules on official portal
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(msg.id, msg.text)}
                        className="inline-flex items-center gap-1 text-slate-400 hover:text-white transition-colors font-semibold ml-3 shrink-0"
                      >
                        {copiedId === msg.id ? (
                          <>
                            <CheckCircle size={12} className="text-emerald-400" /> Copied
                          </>
                        ) : (
                          <>
                            <Copy size={12} /> Copy
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}

        {isSending && (
          <div className="flex justify-start">
            <div className="rounded-2xl rounded-bl-sm bg-slate-950 border border-slate-800 px-4 py-3 flex items-center gap-2.5 text-xs text-slate-300">
              <Loader2 size={15} className="animate-spin text-indigo-400 shrink-0" />
              <span>Analyzing your scholarship context and attached files…</span>
            </div>
          </div>
        )}
        <div ref={endOfChatRef} />
      </div>

      {/* Validation / API Error Strip */}
      {error && (
        <div className="px-4 py-2.5 bg-rose-500/10 border-t border-rose-500/30 flex items-center justify-between gap-2 text-xs text-rose-200">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle size={14} className="text-rose-400 shrink-0" />
            <span className="truncate">{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError('')}
            aria-label="Dismiss error"
            className="text-rose-300 hover:text-white shrink-0"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Composer */}
      <form onSubmit={handleSubmit} className="p-3.5 sm:p-4 bg-slate-950 border-t border-slate-800 space-y-3">
        {/* Queued Files Bar */}
        {queuedFiles.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {queuedFiles.map((file) => (
              <div
                key={file.id}
                className="flex items-center gap-2 bg-slate-900 border border-slate-700 rounded-lg p-1.5 pr-2 max-w-[240px]"
              >
                {file.previewUrl ? (
                  <img
                    src={file.previewUrl}
                    alt={file.name}
                    className="w-8 h-8 object-cover rounded shrink-0"
                  />
                ) : (
                  <div className="w-8 h-8 rounded bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-300 shrink-0">
                    <FileText size={15} />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold text-slate-100 truncate">{file.name}</p>
                  <p className="text-[10px] text-slate-400 tabular-nums">{formatFileSize(file.sizeBytes)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveQueuedFile(file.id)}
                  aria-label={`Remove ${file.name}`}
                  className="p-1 text-slate-400 hover:text-rose-400 rounded shrink-0"
                >
                  <X size={13} />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-end gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf,image/png,image/jpeg,image/webp"
            multiple
            onChange={(e) => {
              addFiles(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />

          <button
            type="button"
            disabled={isSending || queuedFiles.length >= MAX_FILES}
            onClick={() => fileInputRef.current?.click()}
            title="Upload PDF or image (max 3 files, 8 MB each)"
            className="h-11 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white flex items-center gap-1.5 text-xs font-semibold shrink-0 disabled:opacity-50 transition-colors"
          >
            <Paperclip size={16} />
            <span className="hidden sm:inline">Upload</span>
          </button>

          <textarea
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onPaste={handlePaste}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendChatMessage();
              }
            }}
            placeholder={`Ask about ${scholarship.name}, or attach/paste a PDF or screenshot…`}
            className="flex-1 min-h-[44px] max-h-32 bg-slate-900 border border-slate-700 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 outline-none resize-y"
          />

          <button
            type="submit"
            disabled={isSending || (!input.trim() && queuedFiles.length === 0)}
            className="h-11 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 disabled:opacity-50 transition-colors"
          >
            {isSending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
            <span className="hidden sm:inline">Send</span>
          </button>
        </div>

        <p className="text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2">
          <span>Drag & drop or paste screenshots directly · PDF, PNG, JPG, WebP (max 8 MB each, up to 3 files)</span>
          <span className="tabular-nums">{queuedFiles.length}/{MAX_FILES} attached</span>
        </p>
      </form>
    </div>
  );
}
