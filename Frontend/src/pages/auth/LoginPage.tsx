import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  Users,
  Target,
  Handshake,
  Coins,
  TrendingUp,
  AlertCircle,
  X,
} from 'lucide-react';

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState(() => localStorage.getItem('hexachem_remember_email') || '');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (rememberMe) {
        localStorage.setItem('hexachem_remember_email', email);
      } else {
        localStorage.removeItem('hexachem_remember_email');
      }

      await login(email, password);
      navigate('/');
    } catch (err: any) {
      setError(err?.response?.data?.message || err.message || 'Invalid work email or password. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = () => {
    setToastMessage('Enterprise Google SSO is available for verified corporate accounts. Please use your work email and password.');
    setTimeout(() => setToastMessage(null), 4500);
  };

  const handleForgotPassword = (e: React.MouseEvent) => {
    e.preventDefault();
    setToastMessage('Please contact your IT or system administrator to reset your account password.');
    setTimeout(() => setToastMessage(null), 4500);
  };

  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row relative overflow-hidden bg-white">
      {/* =========================================================================
          LEFT PRESENTATION PANEL (MATCHING REFERENCE DESIGN EXACTLY)
      ========================================================================= */}
      <div className="w-full lg:w-[54%] xl:w-[55%] relative flex flex-col justify-center py-10 px-6 sm:px-12 lg:px-14 xl:px-18 z-10 bg-white">
        {/* Soft Organic Background Mint/Emerald Shapes */}
        <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none -z-10">
          {/* Top-center soft mint organic circle shape from reference */}
          <div className="absolute -top-16 left-24 w-[480px] h-[480px] bg-[#e6f9f2] rounded-full blur-2xl opacity-80" />
          {/* Subtle bottom-left wave */}
          <div className="absolute -bottom-24 -left-20 w-[360px] h-[360px] bg-[#eefcf6] rounded-full blur-3xl opacity-70" />
        </div>

        {/* Inner Content Container - Centered and Properly Scaled */}
        <div className="w-full max-w-[580px] mx-auto space-y-7">
          {/* 1. Header Logo */}
          <div className="flex items-center space-x-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#00a86b] flex items-center justify-center text-white font-extrabold text-2xl shadow-md shadow-emerald-600/25">
              H
            </div>
            <span className="font-extrabold text-xl tracking-wider text-slate-900">
              HEXACHEM
            </span>
          </div>

          {/* 2. Headline & Subtitle */}
          <div className="space-y-3">
            <div className="inline-block">
              <span className="inline-flex items-center px-3.5 py-1 rounded-full text-xs font-semibold bg-[#e1f8ef] text-[#047857] border border-[#a7f3d0] shadow-2xs">
                Application B
              </span>
            </div>
            <h1 className="text-3xl sm:text-4xl lg:text-[44px] font-extrabold text-[#0a2f24] tracking-tight leading-[1.12]">
              Sales Funnel Flow
            </h1>
            <p className="text-sm sm:text-[15px] text-slate-600 leading-relaxed max-w-lg">
              A complete CRM & Order-to-Cash platform to manage leads, track opportunities, close deals, and drive revenue.
            </p>
          </div>

          {/* 3. 4 Feature Cards (Exact reference styling with mint-emerald circle badges) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            {/* Card 1: Lead Management */}
            <div className="bg-white rounded-2xl p-3.5 border border-slate-200/90 shadow-xs flex flex-col items-center text-center hover:border-emerald-300 hover:shadow-md transition-all">
              <div className="w-11 h-11 rounded-full bg-[#e8fbf3] border border-[#a7f3d0] text-[#00a86b] flex items-center justify-center mb-2 shadow-2xs">
                <Users className="w-5 h-5 stroke-[2.2]" />
              </div>
              <span className="text-xs font-bold text-slate-800 leading-tight">Lead Management</span>
            </div>

            {/* Card 2: Opportunity Tracking */}
            <div className="bg-white rounded-2xl p-3.5 border border-slate-200/90 shadow-xs flex flex-col items-center text-center hover:border-emerald-300 hover:shadow-md transition-all">
              <div className="w-11 h-11 rounded-full bg-[#e8fbf3] border border-[#a7f3d0] text-[#00a86b] flex items-center justify-center mb-2 shadow-2xs">
                <Target className="w-5 h-5 stroke-[2.2]" />
              </div>
              <span className="text-xs font-bold text-slate-800 leading-tight">Opportunity Tracking</span>
            </div>

            {/* Card 3: Deal Closure */}
            <div className="bg-white rounded-2xl p-3.5 border border-slate-200/90 shadow-xs flex flex-col items-center text-center hover:border-emerald-300 hover:shadow-md transition-all">
              <div className="w-11 h-11 rounded-full bg-[#e8fbf3] border border-[#a7f3d0] text-[#00a86b] flex items-center justify-center mb-2 shadow-2xs">
                <Handshake className="w-5 h-5 stroke-[2.2]" />
              </div>
              <span className="text-xs font-bold text-slate-800 leading-tight">Deal Closure</span>
            </div>

            {/* Card 4: Order-to-Cash */}
            <div className="bg-white rounded-2xl p-3.5 border border-slate-200/90 shadow-xs flex flex-col items-center text-center hover:border-emerald-300 hover:shadow-md transition-all">
              <div className="w-11 h-11 rounded-full bg-[#e8fbf3] border border-[#a7f3d0] text-[#00a86b] flex items-center justify-center mb-2 shadow-2xs">
                <Coins className="w-5 h-5 stroke-[2.2]" />
              </div>
              <span className="text-xs font-bold text-slate-800 leading-tight">Order-to-Cash</span>
            </div>
          </div>

          {/* 4. Dashboard Mockup Window (Polished, Prominent & Matching Reference) */}
          <div className="relative pt-2">
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xl shadow-slate-200/70 p-4">
              {/* Window Header */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center space-x-2">
                  <div className="w-5 h-5 rounded-md bg-[#00a86b] flex items-center justify-center text-white font-bold text-[10px]">
                    H
                  </div>
                  <span className="text-xs font-bold tracking-wider text-slate-800">HEXACHEM</span>
                </div>
                <div className="flex space-x-1.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-slate-200" />
                  <div className="w-2.5 h-2.5 rounded-full bg-slate-200" />
                  <div className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                </div>
              </div>

              {/* Window Body */}
              <div className="grid grid-cols-12 gap-3 mt-3.5">
                {/* Sidebar Navigation */}
                <div className="col-span-3 space-y-1.5 border-r border-slate-100 pr-2">
                  <div className="text-[10px] font-bold px-2 py-1 rounded-lg bg-[#052e24] text-white flex items-center gap-1.5 shadow-2xs">
                    <div className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    <span>Dashboard</span>
                  </div>
                  <div className="text-[10px] text-slate-500 font-medium px-2 py-0.5">Leads</div>
                  <div className="text-[10px] text-slate-500 font-medium px-2 py-0.5">Opportunities</div>
                  <div className="text-[10px] text-slate-500 font-medium px-2 py-0.5">Deals</div>
                  <div className="text-[10px] text-slate-500 font-medium px-2 py-0.5">Orders</div>
                  <div className="text-[10px] text-slate-500 font-medium px-2 py-0.5">Reports</div>
                </div>

                {/* Dashboard Charts */}
                <div className="col-span-9 grid grid-cols-2 gap-3 pl-1 items-center">
                  {/* Sales Funnel Stages */}
                  <div className="bg-[#f8fafc] p-2.5 rounded-xl border border-slate-100/80 flex flex-col items-center">
                    <span className="text-[10px] font-bold text-slate-700 mb-2">Sales Funnel</span>
                    <div className="w-full space-y-1 flex flex-col items-center">
                      <div className="w-full max-w-[110px] bg-[#38bdf8] text-white text-[9px] font-bold py-1 text-center rounded-t shadow-2xs">
                        Leads
                      </div>
                      <div className="w-[85%] max-w-[94px] bg-[#2dd4bf] text-white text-[9px] font-bold py-1 text-center shadow-2xs">
                        Opportunities
                      </div>
                      <div className="w-[70%] max-w-[77px] bg-[#10b981] text-white text-[9px] font-bold py-1 text-center shadow-2xs">
                        Deals
                      </div>
                      <div className="w-[52%] max-w-[57px] bg-[#047857] text-white text-[9px] font-bold py-1 text-center rounded-b shadow-2xs">
                        Revenue
                      </div>
                    </div>
                  </div>

                  {/* Revenue Trend Ascending Bar Chart */}
                  <div className="bg-[#f8fafc] p-2.5 rounded-xl border border-slate-100/80 flex flex-col justify-between">
                    <span className="text-[10px] font-bold text-slate-700 mb-2">Revenue Trend</span>
                    <div className="flex items-end justify-between h-18 px-1 pt-1 pb-0.5">
                      <div className="w-2.5 bg-emerald-200 rounded-t h-[28%]" />
                      <div className="w-2.5 bg-emerald-300 rounded-t h-[46%]" />
                      <div className="w-2.5 bg-emerald-400 rounded-t h-[65%]" />
                      <div className="w-2.5 bg-emerald-500 rounded-t h-[82%]" />
                      <div className="w-2.5 bg-emerald-600 rounded-t h-full" />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Floating Pill: Grow Revenue Faster (Exact Reference Design) */}
            <div className="absolute -top-3.5 -right-3 sm:-right-4 bg-white rounded-2xl shadow-xl shadow-slate-300/60 border border-slate-200/80 py-2 px-3.5 flex items-center space-x-2.5 z-20">
              <div className="relative">
                {/* Green sparkles/accent marks above icon */}
                <div className="absolute -top-2 left-1/2 -translate-x-1/2 flex space-x-1">
                  <span className="w-0.5 h-1.5 bg-[#00a86b] rounded-full rotate-[-20deg]" />
                  <span className="w-0.5 h-1.5 bg-[#00a86b] rounded-full rotate-[20deg]" />
                </div>
                <div className="w-8 h-8 rounded-full bg-[#00a86b] text-white flex items-center justify-center shadow-sm">
                  <TrendingUp className="w-4 h-4 stroke-[2.5]" />
                </div>
              </div>
              <div>
                <span className="text-xs font-extrabold text-slate-900 block leading-tight">
                  Grow Revenue
                </span>
                <span className="text-xs font-extrabold text-slate-900 block leading-tight">
                  Faster
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* =========================================================================
          RIGHT AUTHENTICATION PANEL (DEEP FOREST GREEN WITH FLOATING GLASS CARD)
      ========================================================================= */}
      <div className="w-full lg:w-[46%] xl:w-[45%] min-h-screen relative flex items-center justify-center p-6 sm:p-10 lg:p-12 bg-gradient-to-br from-[#063a2d] via-[#04281f] to-[#021812] overflow-hidden">
        {/* Organic Curved Wave Divider on Left Border of Dark Section */}
        <div className="hidden lg:block absolute top-0 -left-16 h-full w-28 pointer-events-none -z-0">
          <svg
            className="h-full w-full text-[#053227]"
            viewBox="0 0 100 1000"
            preserveAspectRatio="none"
            fill="currentColor"
          >
            <path d="M 100 0 C 40 250, 0 420, 60 700 C 95 860, 80 950, 100 1000 Z" />
          </svg>
        </div>

        {/* Ambient Glowing Green Background Blurs */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-1/4 -right-20 w-[420px] h-[420px] bg-emerald-500/15 rounded-full blur-3xl" />
          <div className="absolute -bottom-20 -left-10 w-[380px] h-[380px] bg-teal-500/10 rounded-full blur-3xl" />
        </div>

        {/* Floating Glassmorphic Login Container */}
        <div className="w-full max-w-[420px] relative z-10 bg-[#093529]/85 backdrop-blur-2xl border border-emerald-500/25 rounded-[32px] p-8 sm:p-10 shadow-2xl shadow-black/50 text-white">
          {/* Hexachem Logo at Top Center */}
          <div className="flex items-center justify-center space-x-2.5 mb-2">
            <div className="w-10 h-10 rounded-xl bg-[#00a86b] flex items-center justify-center text-white font-extrabold text-2xl shadow-lg shadow-emerald-600/30">
              H
            </div>
            <span className="font-extrabold text-xl tracking-wider text-white">
              HEXACHEM
            </span>
          </div>

          {/* Heading */}
          <div className="text-center mt-3 mb-6">
            <h2 className="text-2xl sm:text-[28px] font-bold text-white tracking-tight">
              Welcome Back
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-emerald-100/75">
              Sign in to access Sales Funnel Flow
            </p>
          </div>

          {/* Error Banner */}
          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs flex items-start space-x-2 animate-in fade-in duration-200">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
              <span className="flex-1 leading-relaxed">{error}</span>
            </div>
          )}

          {/* Login Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Work Email Field */}
            <div>
              <label className="flex items-center text-xs font-semibold text-emerald-100/90 mb-1.5 space-x-1.5">
                <Mail className="w-3.5 h-3.5 text-emerald-400" />
                <span>Work Email</span>
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Mail className="w-4 h-4" />
                </div>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your work email"
                  className="w-full bg-white text-slate-800 placeholder-slate-400 text-sm font-medium rounded-xl py-3 pl-10 pr-3.5 border-0 focus:outline-none focus:ring-2 focus:ring-emerald-400 shadow-sm transition-all"
                />
              </div>
            </div>

            {/* Password Field */}
            <div>
              <label className="flex items-center text-xs font-semibold text-emerald-100/90 mb-1.5 space-x-1.5">
                <Lock className="w-3.5 h-3.5 text-emerald-400" />
                <span>Password</span>
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full bg-white text-slate-800 placeholder-slate-400 text-sm font-medium rounded-xl py-3 pl-10 pr-10 border-0 focus:outline-none focus:ring-2 focus:ring-emerald-400 shadow-sm transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 focus:outline-none transition-colors"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Remember Me & Forgot Password Row */}
            <div className="flex items-center justify-between text-xs pt-0.5">
              <label className="flex items-center space-x-2 text-emerald-100/90 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-3.5 h-3.5 rounded border-0 text-emerald-600 focus:ring-0 focus:ring-offset-0 bg-white/90 cursor-pointer"
                />
                <span className="font-medium">Remember me</span>
              </label>

              <button
                type="button"
                onClick={handleForgotPassword}
                className="font-medium text-emerald-400 hover:text-emerald-300 hover:underline transition-colors"
              >
                Forgot password?
              </button>
            </div>

            {/* Sign In Button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 py-3.5 px-4 rounded-xl font-bold text-sm text-white bg-gradient-to-r from-[#00d26a] via-[#05b874] to-[#049a62] hover:opacity-95 shadow-lg shadow-emerald-950/40 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-emerald-400 focus:ring-offset-[#093529] transition-all flex items-center justify-center space-x-2 disabled:opacity-60 cursor-pointer"
            >
              <span>{loading ? 'Signing In...' : 'Sign In'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Divider */}
          <div className="relative my-5">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-emerald-500/20" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="px-3 bg-[#093529] text-emerald-100/60 font-medium">
                or continue with
              </span>
            </div>
          </div>

          {/* Google Sign In Button */}
          <button
            type="button"
            onClick={handleGoogleSignIn}
            className="w-full py-3 px-4 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs sm:text-sm rounded-xl shadow-sm transition-colors flex items-center justify-center space-x-2.5 cursor-pointer"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
              />
            </svg>
            <span>Continue with Google</span>
          </button>
        </div>
      </div>

      {/* Floating Notification Toast */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 flex items-start gap-3 bg-white rounded-xl shadow-2xl border border-slate-200 p-4 min-w-[320px] max-w-sm animate-in slide-in-from-bottom-3 fade-in duration-200">
          <div className="p-1 rounded-lg bg-emerald-50 text-emerald-600 shrink-0 mt-0.5">
            <AlertCircle className="w-4 h-4" />
          </div>
          <p className="text-xs font-medium text-slate-700 flex-1 leading-relaxed">
            {toastMessage}
          </p>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="text-slate-400 hover:text-slate-600 p-0.5 rounded"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
