import React, { useState, useEffect, useMemo } from 'react';
import {
  Mail,
  Send,
  RefreshCw,
  Search,
  CheckCircle2,
  Clock,
  Inbox,
  UserCheck,
  FileCheck2,
  Calendar,
  MessageSquare,
  Award,
  BellRing,
  Megaphone,
  Layers,
} from 'lucide-react';
import Modal from './Modal.jsx';
import api from '../../api/client.js';

const ROLE_CONFIG = {
  ADMIN: {
    title: 'Email Dispatches',
    emptyHint: 'No emails yet.',
    footerLabel: 'Emails',
    categories: [
      { id: 'ALL', label: 'All' },
      { id: 'CREDENTIALS', label: 'Credentials' },
      { id: 'ASSIGNMENT', label: 'Assignments' },
      { id: 'ANNOUNCEMENT', label: 'Announcements' },
      { id: 'SYSTEM', label: 'System' },
    ],
  },
  COORDINATOR: {
    title: 'Email Dispatches',
    emptyHint: 'No emails yet.',
    footerLabel: 'Emails',
    categories: [
      { id: 'ALL', label: 'All' },
      { id: 'CREDENTIALS', label: 'Credentials' },
      { id: 'PROPOSAL', label: 'Proposals' },
      { id: 'DOCUMENT', label: 'Documents' },
      { id: 'PRESENTATION', label: 'Defenses' },
      { id: 'ANNOUNCEMENT', label: 'Announcements' },
      { id: 'SYSTEM', label: 'Portal Updates' },
    ],
  },
  SUPERVISOR: {
    title: 'Email Notifications',
    emptyHint: 'No emails yet.',
    footerLabel: 'Notifications',
    categories: [
      { id: 'ALL', label: 'All' },
      { id: 'PROPOSAL', label: 'Proposals' },
      { id: 'DOCUMENT', label: 'Documents' },
      { id: 'MEETING', label: 'Meetings' },
      { id: 'CHAT', label: 'Chat' },
      { id: 'PRESENTATION', label: 'Defenses' },
      { id: 'ANNOUNCEMENT', label: 'Announcements' },
      { id: 'SYSTEM', label: 'Updates' },
    ],
  },
  EXAMINER: {
    title: 'Email Notifications',
    emptyHint: 'No emails yet.',
    footerLabel: 'Notifications',
    categories: [
      { id: 'ALL', label: 'All' },
      { id: 'PRESENTATION', label: 'Defenses' },
      { id: 'PROPOSAL', label: 'Proposals' },
      { id: 'DOCUMENT', label: 'Documents' },
      { id: 'MEETING', label: 'Meetings' },
      { id: 'CHAT', label: 'Chat' },
      { id: 'ANNOUNCEMENT', label: 'Announcements' },
      { id: 'SYSTEM', label: 'Updates' },
    ],
  },
  FACULTY: {
    title: 'Email Notifications',
    emptyHint: 'No emails yet.',
    footerLabel: 'Emails',
    categories: [
      { id: 'ALL', label: 'All' },
      { id: 'CREDENTIALS', label: 'Credentials' },
      { id: 'ASSIGNMENT', label: 'Assignments' },
      { id: 'ANNOUNCEMENT', label: 'Announcements' },
    ],
  },
};

export default function EmailNotificationModal({ isOpen, onClose, currentUser, activeAssignment }) {
  const [emails, setEmails] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedEmail, setSelectedEmail] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [sendingTest, setSendingTest] = useState(false);
  const [testResult, setTestResult] = useState('');

  const activeRole = useMemo(() => {
    if (currentUser?.capabilities?.includes('ADMIN')) return 'ADMIN';
    const resp = activeAssignment?.responsibility;
    if (resp && ROLE_CONFIG[resp]) return resp;
    return 'FACULTY';
  }, [currentUser, activeAssignment]);

  const roleConfig = ROLE_CONFIG[activeRole] || ROLE_CONFIG.FACULTY;

  const fetchEmails = async () => {
    try {
      setLoading(true);
      const res = await api.get(`/emails?role=${encodeURIComponent(activeRole)}`);
      if (res.success) {
        const list = res.emails || [];
        setEmails(list);
        setSelectedEmail((prev) => {
          if (prev && list.some((e) => (e._id || e.id) === (prev._id || prev.id))) {
            return prev;
          }
          return list.length > 0 ? list[0] : null;
        });
      }
    } catch (err) {
      console.warn('Failed to load email notifications:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setSelectedCategory('ALL');
      setSelectedEmail(null);
      fetchEmails();
    }
  }, [isOpen, activeRole]);

  const handleSendTestEmail = async () => {
    try {
      setSendingTest(true);
      setTestResult('');
      const res = await api.post('/emails/test', {
        targetEmail: currentUser?.email,
        role: activeRole,
      });
      if (res.success) {
        setTestResult(`Test notification dispatched successfully to ${currentUser?.email || 'your email'}.`);
        await fetchEmails();
        if (res.email) setSelectedEmail(res.email);
        setTimeout(() => setTestResult(''), 5000);
      }
    } catch (err) {
      setTestResult(`Error: ${err.message}`);
    } finally {
      setSendingTest(false);
    }
  };

  const categories = roleConfig.categories;

  const filteredEmails = emails.filter((em) => {
    const matchesCategory = selectedCategory === 'ALL' || em.category === selectedCategory;
    const query = searchQuery.toLowerCase().trim();
    if (!query) return matchesCategory;

    const toStr = Array.isArray(em.to) ? em.to.join(' ') : String(em.to || '');
    const subject = String(em.subject || '');
    const text = String(em.text || '');
    const sender = String(em.sentByName || '');

    const matchesQuery =
      subject.toLowerCase().includes(query) ||
      toStr.toLowerCase().includes(query) ||
      text.toLowerCase().includes(query) ||
      sender.toLowerCase().includes(query);

    return matchesCategory && matchesQuery;
  });

  const getCategoryBadge = (cat) => {
    switch (cat) {
      case 'CREDENTIALS':
        return { bg: 'bg-emerald-100 text-emerald-800 border-emerald-300', icon: UserCheck, label: 'Credentials' };
      case 'DOCUMENT':
        return { bg: 'bg-blue-100 text-blue-800 border-blue-300', icon: FileCheck2, label: 'Document' };
      case 'MEETING':
        return { bg: 'bg-sky-100 text-sky-800 border-sky-300', icon: Calendar, label: 'Meeting' };
      case 'CHAT':
        return { bg: 'bg-indigo-100 text-indigo-800 border-indigo-300', icon: MessageSquare, label: 'Chat Message' };
      case 'PROPOSAL':
        return { bg: 'bg-amber-100 text-amber-800 border-amber-300', icon: BellRing, label: 'Proposal' };
      case 'PRESENTATION':
        return { bg: 'bg-purple-100 text-purple-800 border-purple-300', icon: Award, label: 'Defense' };
      case 'ASSIGNMENT':
        return { bg: 'bg-blue-100 text-blue-900 border-blue-300', icon: Layers, label: 'Assignment' };
      case 'ANNOUNCEMENT':
        return { bg: 'bg-rose-100 text-rose-800 border-rose-300', icon: Megaphone, label: 'Announcement' };
      default:
        return { bg: 'bg-slate-100 text-slate-800 border-slate-300', icon: Mail, label: cat || 'Notice' };
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
            <Mail className="w-4 h-4" />
          </div>
          <div className="text-base font-bold text-gray-900 leading-tight">
            {roleConfig.title}
          </div>
        </div>
      }
      size="xl"
    >
      <div className="space-y-4">
        {/* Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-gray-50 p-3 rounded-xl border border-gray-200">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={fetchEmails}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-white border border-gray-300 hover:bg-gray-100 text-gray-700 transition-colors shadow-2xs"
              title="Refresh"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-blue-600' : ''}`} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={handleSendTestEmail}
              disabled={sendingTest}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors shadow-xs"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{sendingTest ? 'Sending...' : 'Send Test Email'}</span>
            </button>
          </div>

          <div className="text-xs text-gray-500 font-medium">
            {currentUser?.email || ''}
          </div>
        </div>

        {testResult && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-xs font-medium flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{testResult}</span>
          </div>
        )}

        {/* Search & Categories */}
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-gray-400" />
            <input
              type="text"
              placeholder="Search by subject, email, or content..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            />
          </div>

          <div className="flex flex-wrap gap-1 items-center overflow-x-auto py-1">
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedCategory(c.id)}
                className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-colors shrink-0 ${
                  selectedCategory === c.id
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        {/* Main Split: Email List & Email Preview */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-[520px] max-h-[65vh]">
          {/* Email List Column */}
          <div className="lg:col-span-5 border border-gray-200 rounded-xl overflow-y-auto bg-white divide-y divide-gray-100 shadow-2xs">
            {loading && emails.length === 0 ? (
              <div className="p-8 text-center text-gray-500 text-xs flex flex-col items-center justify-center h-full">
                <RefreshCw className="w-6 h-6 animate-spin text-blue-600 mb-2" />
                <span>Loading...</span>
              </div>
            ) : filteredEmails.length === 0 ? (
              <div className="p-8 text-center text-gray-500 text-xs flex flex-col items-center justify-center h-full">
                <Inbox className="w-8 h-8 text-gray-300 mb-2" />
                <span className="font-semibold text-gray-700">{roleConfig.emptyHint}</span>
              </div>
            ) : (
              filteredEmails.map((em) => {
                const badgeInfo = getCategoryBadge(em.category);
                const BadgeIcon = badgeInfo.icon;
                const isSelected = (selectedEmail?._id || selectedEmail?.id) === (em._id || em.id);
                const toDisplay = Array.isArray(em.to) ? em.to.join(', ') : em.to;

                return (
                  <button
                    key={em._id || em.id || em.createdAt}
                    type="button"
                    onClick={() => setSelectedEmail(em)}
                    className={`w-full text-left p-3 transition-colors flex flex-col gap-1.5 ${
                      isSelected ? 'bg-blue-50/90 ring-1 ring-inset ring-blue-200' : 'hover:bg-gray-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 w-full">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border ${badgeInfo.bg}`}>
                        <BadgeIcon className="w-3 h-3" />
                        <span>{badgeInfo.label}</span>
                      </span>

                      <span className="text-[10px] text-gray-400 flex items-center gap-1 shrink-0">
                        <Clock className="w-3 h-3" />
                        {new Date(em.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>

                    <div className="text-xs font-bold text-gray-900 line-clamp-1">
                      {em.subject}
                    </div>

                    <div className="text-[11px] text-gray-500 line-clamp-1">
                      To: <span className="font-medium text-gray-700">{toDisplay}</span>
                    </div>

                    <div className="flex items-center justify-between text-[10px] text-gray-400 mt-0.5">
                      <span className="truncate">From: {em.sentByName || 'System'}</span>
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 shrink-0">
                        <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600" />
                        <span>Sent</span>
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Email Preview Column */}
          <div className="lg:col-span-7 border border-gray-200 rounded-xl overflow-hidden bg-white flex flex-col shadow-2xs">
            {selectedEmail ? (
              <div className="flex flex-col h-full">
                {/* Email Header Details */}
                <div className="p-3.5 bg-gray-50 border-b border-gray-200 flex flex-col gap-1.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-gray-900 leading-snug">
                      {selectedEmail.subject}
                    </h3>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-100 border border-emerald-200 px-2 py-0.5 rounded-full shrink-0">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                      <span>{selectedEmail.status === 'SENT' ? 'Sent' : 'Logged'}</span>
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-[11px] text-gray-600 pt-1">
                    <div>
                      <span className="text-gray-400">From:</span>{' '}
                      <strong className="text-gray-800">{selectedEmail.sentByName ? `${selectedEmail.sentByName} (${selectedEmail.from})` : selectedEmail.from}</strong>
                    </div>
                    <div>
                      <span className="text-gray-400">Date:</span>{' '}
                      <span className="text-gray-700">{new Date(selectedEmail.createdAt).toLocaleString()}</span>
                    </div>
                    <div className="sm:col-span-2 truncate">
                      <span className="text-gray-400">To:</span>{' '}
                      <span className="font-semibold text-blue-700">
                        {Array.isArray(selectedEmail.to) ? selectedEmail.to.join(', ') : selectedEmail.to}
                      </span>
                      {selectedEmail.toNames && selectedEmail.toNames.length > 0 && (
                        <span className="text-gray-500 text-[10px] ml-1">
                          ({selectedEmail.toNames.join(', ')})
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Email Body Preview (HTML inside iframe for perfect styling & isolation) */}
                <div className="flex-1 overflow-auto bg-slate-100 p-2 sm:p-4">
                  <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden h-full flex flex-col">
                    <iframe
                      title="Email Content"
                      srcDoc={selectedEmail.html}
                      className="w-full flex-1 border-0 min-h-[340px]"
                      sandbox="allow-same-origin allow-popups"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-full p-8 text-center text-gray-400 text-xs">
                <Mail className="w-10 h-10 text-gray-300 mb-2" />
                <span className="font-semibold text-gray-600">Select an email to read</span>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-gray-500 pt-1 border-t border-gray-100">
          <span>{roleConfig.footerLabel}: <strong>{emails.length}</strong></span>
        </div>
      </div>
    </Modal>
  );
}

