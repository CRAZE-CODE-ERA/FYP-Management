import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  RefreshCw,
  Search,
  Clock,
  FileCheck2,
  Calendar,
  MessageSquare,
  Award,
  BellRing,
  Megaphone,
  ArrowRight,
  Inbox,
  ShieldCheck,
} from 'lucide-react';
import Modal from './Modal.jsx';
import api from '../../api/client.js';

export default function StudentNotificationModal({ isOpen, onClose, studentProfile }) {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [teamCode, setTeamCode] = useState(null);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');

  const fetchNotifications = async () => {
    try {
      setLoading(true);
      const res = await api.get('/student/notifications');
      if (res.success) {
        setNotifications(res.notifications || []);
        setTeamCode(res.teamCode || null);
      }
    } catch (err) {
      console.warn('Failed to load student notifications:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchNotifications();
    }
  }, [isOpen]);

  const categories = [
    { id: 'ALL', label: 'All Updates' },
    { id: 'PORTAL', label: 'Portal' },
    { id: 'PROPOSAL', label: 'Proposal' },
    { id: 'DOCUMENT', label: 'Documents' },
    { id: 'MEETING', label: 'Meetings' },
    { id: 'PRESENTATION', label: 'Defenses' },
    { id: 'CHAT', label: 'Team Chat' },
    { id: 'ANNOUNCEMENT', label: 'Announcements' },
  ];

  const getCategoryMeta = (cat) => {
    switch (cat) {
      case 'PORTAL':
        return { bg: 'bg-emerald-100 text-emerald-800 border-emerald-300', icon: ShieldCheck, label: 'Portal' };
      case 'PROPOSAL':
        return { bg: 'bg-amber-100 text-amber-800 border-amber-300', icon: BellRing, label: 'Proposal' };
      case 'DOCUMENT':
        return { bg: 'bg-blue-100 text-blue-800 border-blue-300', icon: FileCheck2, label: 'Document' };
      case 'MEETING':
        return { bg: 'bg-sky-100 text-sky-800 border-sky-300', icon: Calendar, label: 'Meeting' };
      case 'PRESENTATION':
        return { bg: 'bg-purple-100 text-purple-800 border-purple-300', icon: Award, label: 'Defense' };
      case 'CHAT':
        return { bg: 'bg-indigo-100 text-indigo-800 border-indigo-300', icon: MessageSquare, label: 'Chat' };
      case 'ANNOUNCEMENT':
        return { bg: 'bg-rose-100 text-rose-800 border-rose-300', icon: Megaphone, label: 'Announcement' };
      default:
        return { bg: 'bg-slate-100 text-slate-800 border-slate-300', icon: Bell, label: cat || 'Update' };
    }
  };

  const filtered = notifications.filter((n) => {
    const matchesCat = selectedCategory === 'ALL' || n.category === selectedCategory;
    const q = searchQuery.toLowerCase().trim();
    if (!q) return matchesCat;
    const matchesSearch =
      String(n.title || '').toLowerCase().includes(q) ||
      String(n.message || '').toLowerCase().includes(q) ||
      String(n.actorName || '').toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  const handleOpenRoute = (route) => {
    onClose();
    if (route) navigate(route);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
            <Bell className="w-4 h-4" />
          </div>
          <div className="text-base font-bold text-gray-900 leading-tight">
            Notifications{teamCode ? ` · ${teamCode}` : ''}
          </div>
        </div>
      }
      size="lg"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-gray-50 p-3 rounded-xl border border-gray-200">
          <button
            type="button"
            onClick={fetchNotifications}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-white border border-gray-300 hover:bg-gray-100 text-gray-700 transition-colors shadow-2xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-blue-600' : ''}`} />
            <span>Refresh</span>
          </button>

          {studentProfile?.registrationNo && (
            <div className="text-xs text-gray-500 font-mono">
              {studentProfile.registrationNo}
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-gray-400" />
            <input
              type="text"
              placeholder="Search notifications..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            />
          </div>

          <div className="flex flex-wrap gap-1 items-center py-1">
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

        <div className="border border-gray-200 rounded-xl overflow-y-auto bg-white divide-y divide-gray-100 max-h-[460px] shadow-2xs">
          {loading && notifications.length === 0 ? (
            <div className="p-10 text-center text-gray-500 text-xs flex flex-col items-center justify-center">
              <RefreshCw className="w-6 h-6 animate-spin text-blue-600 mb-2" />
              <span>Loading...</span>
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center text-gray-500 text-xs flex flex-col items-center justify-center">
              <Inbox className="w-8 h-8 text-gray-300 mb-2" />
              <span className="font-semibold text-gray-700">No notifications yet.</span>
            </div>
          ) : (
            filtered.map((n) => {
              const meta = getCategoryMeta(n.category);
              const Icon = meta.icon;

              return (
                <div key={n.id} className="p-3.5 hover:bg-slate-50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border ${meta.bg}`}>
                        <Icon className="w-3 h-3" />
                        <span>{meta.label}</span>
                      </span>
                      <span className="text-[10px] font-mono text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded">
                        {String(n.status || '').replace(/_/g, ' ')}
                      </span>
                      <span className="text-[10px] text-gray-400 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {new Date(n.timestamp).toLocaleString()}
                      </span>
                    </div>

                    <div className="text-xs font-bold text-gray-900">{n.title}</div>
                    <p className="text-xs text-gray-600 leading-relaxed">{n.message}</p>
                    <div className="text-[10px] text-gray-400">
                      Updated by <strong className="text-gray-600">{n.actorName}</strong>
                    </div>
                  </div>

                  {n.route && (
                    <button
                      type="button"
                      onClick={() => handleOpenRoute(n.route)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors shrink-0 self-start sm:self-center"
                    >
                      <span>Open</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between text-xs text-gray-500 pt-1 border-t border-gray-100">
          <span>Total: <strong>{notifications.length}</strong></span>
        </div>
      </div>
    </Modal>
  );
}
