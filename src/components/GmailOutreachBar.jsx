import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle, CheckCircle, ExternalLink, FileText, Loader2,
  Mail, Paperclip, Search, Send, X, LogOut
} from 'lucide-react';
import {
  buildGmailComposeUrl,
  connectGmail,
  createGmailDraft,
  disconnectGmail,
  getGmailConnectionSnapshot,
  initGmailAuth,
  parseDraftEmail,
  sendGmailMessage,
} from '../gmailClient';

const MAX_ATTACHMENTS = 3;
const MAX_TOTAL_BYTES = 10 * 1024 * 1024; // 10 MB

const GoogleGIcon = () => (
  <svg
    version="1.1"
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 48 48"
    className="w-4 h-4 shrink-0"
    aria-hidden="true"
  >
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    <path fill="none" d="M0 0h48v48H0z" />
  </svg>
);

export default function GmailOutreachBar({
  prof,
  draftText = '',
  onEmailChange,
  onDraftChange,
  onEmailSent,
  onFindEmail,
}) {
  const [gmailState, setGmailState] = useState(() => getGmailConnectionSnapshot());
  const [isConnecting, setIsConnecting] = useState(false);
  const [isFindingEmail, setIsFindingEmail] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [modalTo, setModalTo] = useState('');
  const [modalSubject, setModalSubject] = useState('');
  const [modalBody, setModalBody] = useState('');
  const [modalError, setModalError] = useState(null); // { text, needsReconnect }
  const [customSubject, setCustomSubject] = useState('');
  const [subjectDirtyForProf, setSubjectDirtyForProf] = useState('');
  const [attachments, setAttachments] = useState([]);
  const [statusNotice, setStatusNotice] = useState(null); // { type: 'success' | 'error' | 'info', text, link?, linkLabel?, needsReconnect? }
  const fileInputRef = useRef(null);

  useEffect(() => {
    return initGmailAuth((next) => setGmailState(next));
  }, []);

  const fallbackSubject = useMemo(
    () => `Research & Prospective Graduate Student Inquiry — ${prof?.university || 'Your Lab'}`,
    [prof?.university]
  );

  const parsed = useMemo(
    () => parseDraftEmail(draftText, fallbackSubject),
    [draftText, fallbackSubject]
  );

  const activeSubject = subjectDirtyForProf === prof?.id ? customSubject : parsed.subject;
  const activeBody = parsed.body;
  const recipientEmail = (prof?.email || '').trim();
  const isValidRecipient = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail);
  const hasDraft = Boolean(activeBody.trim());

  const composeUrl = useMemo(
    () => buildGmailComposeUrl({ to: recipientEmail, subject: activeSubject, body: activeBody }),
    [recipientEmail, activeSubject, activeBody]
  );

  const directorySearchUrl = useMemo(() => {
    const q = [prof?.name, prof?.university, prof?.department, 'official email'].filter(Boolean).join(' ');
    return `https://www.google.com/search?q=${encodeURIComponent(q)}`;
  }, [prof?.name, prof?.university, prof?.department]);

  const handleFindOfficialEmail = async () => {
    if (!onFindEmail || !prof) return;
    setIsFindingEmail(true);
    setStatusNotice(null);
    try {
      const res = await onFindEmail(prof);
      if (res?.email && res?.verified) {
        setStatusNotice({
          type: 'success',
          text: `Verified email filled: ${res.email}${res.sourceTitle ? ` (${res.sourceTitle})` : ''}`,
          link: res.sourceUrl || directorySearchUrl,
          linkLabel: 'Verify Source',
        });
      } else {
        setStatusNotice({
          type: 'info',
          text: res?.note || 'Could not confirm an official email automatically. Check the faculty page and paste it above.',
          link: res?.searchUrl || directorySearchUrl,
          linkLabel: 'Search Directory',
        });
      }
    } catch (err) {
      setStatusNotice({
        type: 'error',
        text: err?.message || 'Could not look up professor email right now.',
        link: directorySearchUrl,
        linkLabel: 'Search Directory',
      });
    } finally {
      setIsFindingEmail(false);
    }
  };

  const handleConnect = async (forceConsent = false) => {
    setIsConnecting(true);
    setStatusNotice(null);
    try {
      const res = await connectGmail({ forceConsent });
      setGmailState(getGmailConnectionSnapshot());
      setModalError(null);
      setStatusNotice({ type: 'success', text: `Connected Gmail (${res.email}) with Draft & Send permission.` });
    } catch (err) {
      setStatusNotice({
        type: 'error',
        text: err?.message || 'Google sign-in was cancelled or blocked. Please allow pop-ups and try again.',
        needsReconnect: err?.code === 'INSUFFICIENT_SCOPE',
      });
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    await disconnectGmail();
    setGmailState(getGmailConnectionSnapshot());
    setStatusNotice({ type: 'info', text: 'Disconnected Gmail account.' });
  };

  const handleFileSelect = (e) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = '';
    if (picked.length === 0) return;

    const combined = [...attachments, ...picked];
    const wasTruncated = combined.length > MAX_ATTACHMENTS;
    const merged = combined.slice(0, MAX_ATTACHMENTS);
    const totalBytes = merged.reduce((sum, f) => sum + (f.size || 0), 0);
    if (totalBytes > MAX_TOTAL_BYTES) {
      setStatusNotice({ type: 'error', text: 'Attachments exceed 10 MB total. Please select smaller files.' });
      return;
    }
    setAttachments(merged);
    if (wasTruncated) {
      setStatusNotice({
        type: 'info',
        text: `Maximum ${MAX_ATTACHMENTS} attachments allowed — kept the first ${MAX_ATTACHMENTS} file${MAX_ATTACHMENTS === 1 ? '' : 's'} and skipped the extra file${combined.length - MAX_ATTACHMENTS === 1 ? '' : 's'}.`,
      });
    } else {
      setStatusNotice(null);
    }
  };

  const handleRemoveAttachment = (index) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSaveGmailDraft = async () => {
    setStatusNotice(null);
    if (!gmailState.connected) {
      setStatusNotice({ type: 'info', text: 'Connect Gmail above first to save a draft directly into your Gmail account.' });
      return;
    }
    if (!hasDraft) {
      setStatusNotice({ type: 'error', text: 'Generate or write an email draft first.' });
      return;
    }
    setIsSavingDraft(true);
    try {
      await createGmailDraft({
        to: recipientEmail,
        subject: activeSubject,
        body: activeBody,
        attachments,
      });
      setStatusNotice({
        type: 'success',
        text: 'Saved to your Gmail Drafts! Review, attach CV if needed, and send anytime.',
        link: 'https://mail.google.com/mail/u/0/#drafts',
        linkLabel: 'Open Gmail Drafts',
      });
    } catch (err) {
      const needsReconnect =
        err?.code === 'TOKEN_EXPIRED' ||
        err?.code === 'NOT_CONNECTED' ||
        err?.code === 'INSUFFICIENT_SCOPE';
      if (needsReconnect) {
        setGmailState({ connected: false, email: null });
      }
      setStatusNotice({
        type: 'error',
        text: err?.message || 'Could not save Gmail draft.',
        needsReconnect,
      });
    } finally {
      setIsSavingDraft(false);
    }
  };

  const handleOpenSendConfirm = () => {
    setStatusNotice(null);
    setModalError(null);
    if (!gmailState.connected) {
      setStatusNotice({
        type: 'info',
        text: 'Connect Gmail above first to send directly from ScholarBridge.',
        needsReconnect: true,
      });
      return;
    }
    if (!hasDraft) {
      setStatusNotice({ type: 'error', text: 'Generate or write an email draft first.' });
      return;
    }
    if (!isValidRecipient) {
      setStatusNotice({ type: 'error', text: 'Enter the professor’s valid email address in the "To" field first.' });
      return;
    }
    setModalTo(recipientEmail);
    setModalSubject(activeSubject);
    setModalBody(activeBody);
    setShowConfirmModal(true);
  };

  const handleConfirmSend = async () => {
    const finalTo = modalTo.trim();
    const finalSubject = modalSubject.trim();
    const finalBody = modalBody;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(finalTo)) {
      setModalError({ text: 'Please enter a valid recipient email address in the "To" field.', needsReconnect: false });
      return;
    }
    if (!finalBody.trim()) {
      setModalError({ text: 'Email message cannot be empty.', needsReconnect: false });
      return;
    }

    setIsSending(true);
    setStatusNotice(null);
    setModalError(null);
    try {
      await sendGmailMessage({
        to: finalTo,
        subject: finalSubject,
        body: finalBody,
        attachments,
      });
      if (finalTo !== recipientEmail) onEmailChange?.(finalTo);
      if (finalSubject !== activeSubject) {
        setSubjectDirtyForProf(prof?.id || '');
        setCustomSubject(finalSubject);
      }
      if (finalBody !== activeBody || finalSubject !== activeSubject) {
        onDraftChange?.(finalSubject ? `Subject: ${finalSubject}\n\n${finalBody}` : finalBody);
      }
      setShowConfirmModal(false);
      setAttachments([]);
      onEmailSent?.();
      setStatusNotice({
        type: 'success',
        text: `Email sent to ${finalTo}! Status updated to Contacted.`,
        link: 'https://mail.google.com/mail/u/0/#sent',
        linkLabel: 'View in Gmail Sent',
      });
    } catch (err) {
      const needsReconnect =
        err?.code === 'TOKEN_EXPIRED' ||
        err?.code === 'NOT_CONNECTED' ||
        err?.code === 'INSUFFICIENT_SCOPE';
      if (needsReconnect) {
        setGmailState({ connected: false, email: null });
      }
      const message = err?.message || 'Failed to send email via Gmail.';
      setModalError({ text: message, needsReconnect });
      setStatusNotice({ type: 'error', text: message, needsReconnect });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-3">
      {/* Header / Gmail Connection Status */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-800">
        <div className="flex items-center gap-2 min-w-0">
          <Mail size={14} className="text-indigo-400 shrink-0" />
          <span className="text-xs font-bold text-slate-200 truncate">Send or Open in Gmail</span>
        </div>

        {gmailState.connected ? (
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[11px] font-semibold text-emerald-300 truncate max-w-[170px]" title={gmailState.email || ''}>
              {gmailState.email || 'Gmail Connected'}
            </span>
            <button
              type="button"
              onClick={handleDisconnect}
              className="text-[11px] text-slate-400 hover:text-slate-200 inline-flex items-center gap-1 shrink-0"
              title="Disconnect Gmail"
            >
              <LogOut size={11} />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => handleConnect(false)}
            disabled={isConnecting}
            className="px-2.5 py-1.5 rounded-md bg-white hover:bg-slate-100 text-slate-800 text-[11px] font-semibold inline-flex items-center gap-1.5 shadow-sm transition-colors disabled:opacity-60 shrink-0"
          >
            {isConnecting ? <Loader2 size={13} className="animate-spin text-slate-600" /> : <GoogleGIcon />}
            <span>
              {isConnecting
                ? 'Connecting...'
                : gmailState.rememberedEmail
                  ? 'Resume Gmail'
                  : 'Sign in with Google'}
            </span>
          </button>
        )}
      </div>

      {!gmailState.connected && gmailState.rememberedEmail && (
        <p className="text-[10px] text-slate-400 leading-snug -mt-1.5">
          Previously connected as <strong className="text-slate-200">{gmailState.rememberedEmail}</strong>. For security, Gmail tokens reset when the page reloads — click <strong className="text-slate-200">Resume Gmail</strong> once per session (switching professors stays connected automatically).
        </p>
      )}

      {/* Recipient Email & Subject */}
      <div className="space-y-2">
        <div>
          <div className="flex items-center justify-between gap-2 mb-1">
            <label className="text-[10px] text-slate-500 uppercase font-bold">To (Professor Email)</label>
            <a
              href={directorySearchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[10px] font-semibold text-indigo-400 hover:text-indigo-300 inline-flex items-center gap-1"
            >
              Search Directory <ExternalLink size={10} />
            </a>
          </div>
          <div className="flex items-center gap-1.5">
            <input
              type="email"
              value={prof?.email || ''}
              onChange={(e) => onEmailChange?.(e.target.value)}
              placeholder="professor@university.edu"
              className="flex-1 min-w-0 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:border-indigo-500 outline-none"
            />
            {onFindEmail && (
              <button
                type="button"
                onClick={handleFindOfficialEmail}
                disabled={isFindingEmail}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-indigo-600/20 hover:bg-indigo-600/35 border border-indigo-500/40 text-indigo-200 inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors disabled:opacity-50"
                title="Search official faculty page for this professor's email"
              >
                {isFindingEmail ? <Loader2 size={12} className="animate-spin" /> : <Search size={12} />}
                {isFindingEmail ? 'Finding...' : 'Find Email'}
              </button>
            )}
          </div>
          {!recipientEmail && (
            <p className="text-[10px] text-slate-500 mt-1">
              No email saved yet for {prof?.name || 'this professor'} — click <strong className="text-slate-300">Find Email</strong> or paste it above so Gmail fills <strong className="text-slate-300">To</strong> automatically.
            </p>
          )}
        </div>

        <div>
          <label className="text-[10px] text-slate-500 uppercase font-bold mb-1 block">Subject</label>
          <input
            type="text"
            value={activeSubject}
            onChange={(e) => {
              setSubjectDirtyForProf(prof?.id || '');
              setCustomSubject(e.target.value);
            }}
            placeholder="Subject line for your email"
            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:border-indigo-500 outline-none"
          />
        </div>
      </div>

      {/* Optional Attachment Picker */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={attachments.length >= MAX_ATTACHMENTS}
            className="text-[11px] font-semibold text-indigo-300 hover:text-indigo-200 inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Paperclip size={12} />
            Attach CV / PDF ({attachments.length}/{MAX_ATTACHMENTS})
          </button>
          <span className="text-[10px] text-slate-500">Max 10 MB total (for Gmail API actions)</span>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.doc,.docx,image/png,image/jpeg"
            onChange={handleFileSelect}
            className="hidden"
          />
        </div>

        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {attachments.map((file, idx) => (
              <span
                key={`${file.name}_${idx}`}
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-[11px] text-slate-200 max-w-full"
              >
                <FileText size={11} className="text-indigo-400 shrink-0" />
                <span className="truncate max-w-[160px]">{file.name}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveAttachment(idx)}
                  className="text-slate-400 hover:text-rose-300"
                  aria-label={`Remove ${file.name}`}
                >
                  <X size={11} />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Action Buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <button
          type="button"
          onClick={handleOpenSendConfirm}
          disabled={!hasDraft || isSending || isSavingDraft}
          className="px-3 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-45"
        >
          {isSending ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
          Send via Gmail
        </button>

        <button
          type="button"
          onClick={handleSaveGmailDraft}
          disabled={!hasDraft || isSavingDraft || isSending}
          className="px-3 py-2 rounded-lg text-xs font-bold bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-45"
        >
          {isSavingDraft ? <Loader2 size={13} className="animate-spin" /> : <FileText size={13} />}
          Save Draft
        </button>

        <a
          href={hasDraft ? composeUrl : undefined}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => {
            if (!hasDraft) {
              e.preventDefault();
              setStatusNotice({ type: 'error', text: 'Generate or write an email draft first.' });
            }
          }}
          className={`px-3 py-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
            hasDraft
              ? 'bg-indigo-600/20 hover:bg-indigo-600/35 border border-indigo-500/40 text-indigo-200'
              : 'bg-slate-900 border border-slate-800 text-slate-500 cursor-not-allowed'
          }`}
        >
          Open in Gmail <ExternalLink size={12} />
        </a>
      </div>

      {/* Inline Status / Feedback Banner */}
      {statusNotice && (
        <div
          className={`rounded-lg px-3 py-2 text-[11px] flex items-start gap-2 border ${
            statusNotice.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
              : statusNotice.type === 'error'
                ? 'bg-rose-500/10 border-rose-500/35 text-rose-200'
                : 'bg-amber-500/10 border-amber-500/35 text-amber-200'
          }`}
        >
          {statusNotice.type === 'success' ? (
            <CheckCircle size={13} className="text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle size={13} className="shrink-0 mt-0.5" />
          )}
          <div className="space-y-1.5 min-w-0">
            <p className="leading-snug">{statusNotice.text}</p>
            <div className="flex flex-wrap items-center gap-3">
              {statusNotice.link && (
                <a
                  href={statusNotice.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-bold underline text-white/90 hover:text-white"
                >
                  {statusNotice.linkLabel} <ExternalLink size={11} />
                </a>
              )}
              {statusNotice.needsReconnect && (
                <button
                  type="button"
                  disabled={isConnecting}
                  onClick={() => handleConnect(true)}
                  className="inline-flex items-center gap-1 font-bold px-2.5 py-1 rounded bg-white text-slate-900 hover:bg-slate-100 transition-colors disabled:opacity-60"
                >
                  {isConnecting ? <Loader2 size={11} className="animate-spin" /> : <GoogleGIcon />}
                  Reconnect Gmail
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mandatory Explicit Confirmation Modal Before Sending (portaled to body above side drawer) */}
      {showConfirmModal && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-4 border-b border-slate-800 bg-slate-950 flex items-center justify-between gap-2">
              <h4 className="font-bold text-sm text-slate-100 flex items-center gap-2">
                <Send size={15} className="text-emerald-400" /> Confirm & Send Email via Gmail
              </h4>
              <button
                type="button"
                disabled={isSending}
                onClick={() => {
                  setModalError(null);
                  setShowConfirmModal(false);
                }}
                className="text-slate-400 hover:text-white p-1"
                aria-label="Close confirmation"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-3 overflow-y-auto text-xs">
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 font-bold uppercase text-[10px] w-14 shrink-0">From:</span>
                  <span className="text-slate-200 truncate">{gmailState.email || 'Not connected'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <label htmlFor="gmail-confirm-to" className="text-slate-500 font-bold uppercase text-[10px] w-14 shrink-0">To:</label>
                  <input
                    id="gmail-confirm-to"
                    type="email"
                    value={modalTo}
                    onChange={(e) => setModalTo(e.target.value)}
                    placeholder="professor@university.edu"
                    className="flex-1 min-w-0 bg-slate-900 border border-slate-700 rounded px-2.5 py-1 text-xs text-emerald-300 font-semibold focus:border-indigo-500 outline-none"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <label htmlFor="gmail-confirm-subject" className="text-slate-500 font-bold uppercase text-[10px] w-14 shrink-0">Subject:</label>
                  <input
                    id="gmail-confirm-subject"
                    type="text"
                    value={modalSubject}
                    onChange={(e) => setModalSubject(e.target.value)}
                    placeholder="Email subject line"
                    className="flex-1 min-w-0 bg-slate-900 border border-slate-700 rounded px-2.5 py-1 text-xs text-slate-100 font-semibold focus:border-indigo-500 outline-none"
                  />
                </div>
                {attachments.length > 0 && (
                  <div className="flex items-start gap-2 pt-0.5">
                    <span className="text-slate-500 font-bold uppercase text-[10px] w-14 shrink-0 mt-0.5">Files:</span>
                    <span className="text-indigo-300 break-words">{attachments.map((f) => f.name).join(', ')}</span>
                  </div>
                )}
              </div>

              {modalError && (
                <div className="bg-rose-500/15 border border-rose-500/40 text-rose-200 rounded-lg px-3 py-2.5 text-[11px] flex items-start gap-2">
                  <AlertTriangle size={14} className="text-rose-400 shrink-0 mt-0.5" />
                  <div className="space-y-2 min-w-0">
                    <p className="leading-snug font-semibold">{modalError.text}</p>
                    {modalError.needsReconnect && (
                      <button
                        type="button"
                        disabled={isConnecting}
                        onClick={() => handleConnect(true)}
                        className="inline-flex items-center gap-1.5 font-bold px-3 py-1.5 rounded-md bg-white text-slate-900 hover:bg-slate-100 transition-colors disabled:opacity-60"
                      >
                        {isConnecting ? <Loader2 size={12} className="animate-spin" /> : <GoogleGIcon />}
                        Reconnect Gmail & Grant Permission
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/attach(ed|ment|ing)|cv|resume/i.test(modalBody) && attachments.length === 0 && (
                <div className="bg-amber-500/10 border border-amber-500/35 text-amber-200 rounded-lg px-3 py-2 text-[11px] flex items-start gap-2">
                  <AlertTriangle size={13} className="text-amber-400 shrink-0 mt-0.5" />
                  <span>Your email mentions an attachment or CV, but no file is attached yet. You can cancel to attach your PDF or send as-is.</span>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label htmlFor="gmail-confirm-body" className="text-[10px] text-slate-500 uppercase font-bold">Edit Message Before Sending</label>
                  <span className="text-[10px] text-slate-500">Changes save automatically when sent</span>
                </div>
                <textarea
                  id="gmail-confirm-body"
                  value={modalBody}
                  onChange={(e) => setModalBody(e.target.value)}
                  className="w-full h-60 bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded-lg p-3 text-xs text-slate-200 font-mono leading-relaxed outline-none resize-y"
                />
              </div>
            </div>

            <div className="p-4 border-t border-slate-800 bg-slate-950 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isSending}
                onClick={() => {
                  setModalError(null);
                  setShowConfirmModal(false);
                }}
                className="px-4 py-2 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSending || !gmailState.connected || !modalBody.trim()}
                onClick={handleConfirmSend}
                className="px-4 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                {isSending ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                {isSending ? 'Sending...' : 'Confirm & Send Email'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
