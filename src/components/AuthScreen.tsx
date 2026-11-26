import React, { useState } from 'react';
import { Droplets, ShieldCheck, Truck, User, UserPlus } from 'lucide-react';
import { demoStore } from '../services/demoStore';
import type { UserAccount } from '../types/domain';
import { isFirebaseConfigured } from '../lib/firebase';

interface AuthScreenProps {
  onAuthenticated: (user: UserAccount) => void;
}

const BHAGALPUR_LOCALITIES = [
  'Tilkamanjhi',
  'Adampur',
  'Khalifabagh',
  'Sabour',
  'Nathnagar',
  'Zero Mile',
  'Barari',
  'Tatarpur',
  'Mirjanhat',
  'Bhikhanpur',
];

export const AuthScreen: React.FC<AuthScreenProps> = ({ onAuthenticated }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('customer@waterdemo.in');
  const [password, setPassword] = useState('Demo@1234');
  const [error, setError] = useState<string | null>(null);

  // Registration fields
  const [regName, setRegName] = useState('');
  const [regMobile, setRegMobile] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('Demo@1234');
  const [regAddress, setRegAddress] = useState('');
  const [regLocality, setRegLocality] = useState('Tilkamanjhi');
  const [regLandmark, setRegLandmark] = useState('');

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const user = demoStore.authenticate(email, password);
    if (!user) {
      setError('Invalid demo email or password. Use one of the seeded demo accounts below.');
      return;
    }
    onAuthenticated(user);
  };

  const quickLogin = (demoEmail: string) => {
    setError(null);
    const user = demoStore.authenticate(demoEmail, 'Demo@1234');
    if (user) {
      onAuthenticated(user);
    }
  };

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!regName.trim() || !regMobile.trim() || !regEmail.trim() || !regAddress.trim()) {
      setError('Please fill in all required customer profile fields.');
      return;
    }
    const res = demoStore.registerDemoCustomer({
      name: regName,
      mobile: regMobile,
      email: regEmail,
      password: regPassword,
      address: regAddress,
      locality: regLocality,
      landmark: regLandmark || `Near ${regLocality} Chowk`,
    });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onAuthenticated(res.user);
  };

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8">
      <div className="mx-auto max-w-md">
        {/* Demo Banner */}
        <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-center text-xs font-medium text-amber-900">
          <span className="font-bold">DEMO ENVIRONMENT</span> •{' '}
          {isFirebaseConfigured ? 'Firebase Connected' : 'Local Demo Adapter (Bhagalpur, Bihar)'}
          <div className="mt-0.5 text-[11px] text-amber-700">
            Simulated workflows only — no real payments, SMS OTPs, or deliveries.
          </div>
        </div>

        {/* Brand Header */}
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-700 text-white shadow-sm">
            <Droplets className="h-8 w-8" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Organise Water</h1>
          <p className="mt-1 text-sm text-slate-600">
            20L Water Supply, Subscriptions &amp; Smart QR Jar Tracking
          </p>
        </div>

        {/* Auth Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`rounded-lg py-2 text-sm font-semibold transition ${
                mode === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Demo Login
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`rounded-lg py-2 text-sm font-semibold transition ${
                mode === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              New Customer
            </button>
          </div>

          {error && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          {mode === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Demo Email
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-sky-600 focus:ring-2 focus:ring-sky-100 focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Demo Password
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-sky-600 focus:ring-2 focus:ring-sky-100 focus:outline-none"
                  required
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-sky-700 py-3 text-sm font-semibold text-white hover:bg-sky-800"
              >
                Sign In to Demo
              </button>

              <div className="border-t border-slate-100 pt-4">
                <div className="mb-2.5 text-xs font-semibold text-slate-500 uppercase">
                  One-Click Role Switch (Password: Demo@1234)
                </div>
                <div className="grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    onClick={() => quickLogin('customer@waterdemo.in')}
                    className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-left hover:border-sky-300 hover:bg-sky-50"
                  >
                    <div className="flex items-center gap-2.5">
                      <User className="h-4 w-4 text-sky-700" />
                      <div>
                        <div className="text-xs font-bold text-slate-900">Customer App</div>
                        <div className="font-mono text-[11px] text-slate-500">
                          customer@waterdemo.in (Rahul Kumar)
                        </div>
                      </div>
                    </div>
                    <span className="rounded-md bg-sky-100 px-2 py-0.5 text-[11px] font-semibold text-sky-800">
                      Enter
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => quickLogin('admin@waterdemo.in')}
                    className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-left hover:border-emerald-300 hover:bg-emerald-50"
                  >
                    <div className="flex items-center gap-2.5">
                      <ShieldCheck className="h-4 w-4 text-emerald-700" />
                      <div>
                        <div className="text-xs font-bold text-slate-900">
                          Supplier / Admin Dashboard
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">
                          admin@waterdemo.in (Ganga Pure Waters)
                        </div>
                      </div>
                    </div>
                    <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                      Enter
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => quickLogin('staff@waterdemo.in')}
                    className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-left hover:border-indigo-300 hover:bg-indigo-50"
                  >
                    <div className="flex items-center gap-2.5">
                      <Truck className="h-4 w-4 text-indigo-700" />
                      <div>
                        <div className="text-xs font-bold text-slate-900">Delivery Staff App</div>
                        <div className="font-mono text-[11px] text-slate-500">
                          staff@waterdemo.in (Ramesh Yadav)
                        </div>
                      </div>
                    </div>
                    <span className="rounded-md bg-indigo-100 px-2 py-0.5 text-[11px] font-semibold text-indigo-800">
                      Enter
                    </span>
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Full Name</label>
                <input
                  type="text"
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="e.g. Ankit Raj"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Mobile Number
                  </label>
                  <input
                    type="tel"
                    value={regMobile}
                    onChange={(e) => setRegMobile(e.target.value)}
                    placeholder="+91 98350 XXXXX"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Bhagalpur Locality
                  </label>
                  <select
                    value={regLocality}
                    onChange={(e) => setRegLocality(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    {BHAGALPUR_LOCALITIES.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Delivery Address
                </label>
                <input
                  type="text"
                  value={regAddress}
                  onChange={(e) => setRegAddress(e.target.value)}
                  placeholder="House No, Street / Mohalla"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Landmark</label>
                <input
                  type="text"
                  value={regLandmark}
                  onChange={(e) => setRegLandmark(e.target.value)}
                  placeholder="Near Chowk / Mandir / School"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Email</label>
                  <input
                    type="email"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="you@waterdemo.in"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Password</label>
                  <input
                    type="password"
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    required
                  />
                </div>
              </div>
              <button
                type="submit"
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-sky-700 py-3 text-sm font-semibold text-white hover:bg-sky-800"
              >
                <UserPlus className="h-4 w-4" />
                Create Demo Customer Account
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
