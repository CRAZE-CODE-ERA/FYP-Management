import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { GraduationCap, Shield, LogIn, CheckCircle2, AlertCircle, KeyRound, Sparkles } from 'lucide-react';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email || !password) return;

    try {
      setLoading(true);
      setError('');
      const res = await login(email, password);

      // Route based on role
      if (res.user.capabilities.includes('ADMIN')) {
        navigate('/admin/dashboard');
      } else if (res.user.capabilities.includes('STUDENT')) {
        navigate('/student/dashboard');
      } else if (res.assignments?.[0]?.responsibility === 'COORDINATOR') {
        navigate('/coordinator/dashboard');
      } else if (res.assignments?.[0]?.responsibility === 'SUPERVISOR') {
        navigate('/supervisor/dashboard');
      } else if (res.assignments?.[0]?.responsibility === 'EXAMINER') {
        navigate('/examiner/dashboard');
      } else {
        navigate('/coordinator/dashboard');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleFillCredentials = (targetEmail, targetPassword) => {
    setEmail(targetEmail);
    setPassword(targetPassword);
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      {/* Top Banner */}
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <div className="w-12 h-12 bg-blue-700 text-white rounded-xl mx-auto flex items-center justify-center shadow-sm">
          <GraduationCap className="w-7 h-7" />
        </div>
        <h2 className="mt-4 text-2xl font-bold text-gray-900 tracking-tight">
          FYP Management System
        </h2>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-md px-4">
        <div className="bg-white py-7 px-6 shadow-sm rounded-xl border border-gray-200 sm:px-9">
          <div className="flex flex-col justify-between">
            <div>
              <h3 className="text-base font-bold text-gray-900 mb-5">Sign In</h3>

              {error && (
                <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700">
                    Email
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    placeholder="admin@university.edu"
                    className="mt-1 block w-full px-3.5 py-2.5 bg-white border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700">
                    Password
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    placeholder="••••••••"
                    className="mt-1 block w-full px-3.5 py-2.5 bg-white border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 border border-transparent rounded-lg text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors disabled:opacity-50"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{loading ? 'Signing in...' : 'Sign In'}</span>
                </button>
              </form>
            </div>

            <div className="mt-5 pt-4 border-t border-gray-200">
              <button
                type="button"
                onClick={() => handleFillCredentials('admin@university.edu', 'Admin@123')}
                className="w-full text-xs text-blue-700 hover:text-blue-800 font-semibold flex items-center justify-center gap-1.5 py-2 rounded-lg border border-blue-200 bg-blue-50/70 hover:bg-blue-100 transition-colors"
              >
                <KeyRound className="w-3.5 h-3.5 text-blue-600" />
                <span>Use Admin Demo</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

