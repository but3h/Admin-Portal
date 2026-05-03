import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, orderBy } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Users, Mail, ShieldCheck, Clock } from 'lucide-react';
import { motion } from 'motion/react';
import { format } from 'date-fns';

interface AdminSession {
  id: string;
  email: string;
  displayName?: string;
  lastSeen?: any;
}

// Hardcoded authorized list from AdminGuard
const AUTHORIZED_EMAILS = [
  "butchh246@gmail.com",
  "toyo8269@gmail.com",
  "thaesuhtwe2008@gmail.com"
];

export function Admins() {
  const [activeAdmins, setActiveAdmins] = useState<AdminSession[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(collection(db, 'admins'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as AdminSession[];
      setActiveAdmins(docs);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  return (
    <div className="space-y-8 pb-10">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-black text-slate-900 tracking-tight">Admin & Staff</h1>
        <p className="text-slate-500 font-medium">Manage authorized portal access and track active sessions.</p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Authorized List */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 px-2">
            <ShieldCheck size={18} className="text-slate-900" />
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-widest">Authorized Access List</h2>
          </div>
          
          <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="divide-y divide-slate-100">
              {AUTHORIZED_EMAILS.map((email, index) => (
                <div key={email} className="p-5 flex items-center justify-between hover:bg-slate-50 transition-colors">
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400">
                      <Mail size={18} />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900">{email}</div>
                      <div className="text-[10px] font-black text-slate-400 uppercase tracking-tighter">
                        {index === 0 ? 'Master Administrator' : 'Administrator'}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-green-500" />
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Authorized</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <p className="px-4 text-[10px] text-slate-400 font-medium leading-relaxed italic">
            * Only users with these verified email addresses can bypass the login gate and access Firestore data.
          </p>
        </section>

        {/* Active Sessions Tracking */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 px-2">
            <Users size={18} className="text-slate-900" />
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-widest">Active Admin Profiles</h2>
          </div>

          <div className="bg-slate-900 rounded-3xl p-6 text-white shadow-xl shadow-slate-200">
            {loading ? (
              <div className="py-10 text-center text-slate-400 text-xs animate-pulse">Syncing profiles...</div>
            ) : activeAdmins.length === 0 ? (
              <div className="py-10 text-center text-slate-400 text-xs italic">No active profiles synced yet.</div>
            ) : (
              <div className="space-y-4">
                {activeAdmins.map(admin => (
                  <div key={admin.id} className="flex items-center justify-between bg-white/5 p-4 rounded-2xl border border-white/10 hover:bg-white/10 transition-colors group">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-indigo-500 flex items-center justify-center text-[10px] font-bold">
                        {admin.email[0].toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate group-hover:text-indigo-300 transition-colors">{admin.displayName || admin.email}</div>
                        <div className="flex items-center gap-2 text-[9px] text-slate-400 mt-0.5 font-medium">
                          <div className="flex items-center gap-1">
                            <Clock size={10} className="text-indigo-400" />
                            <span>{admin.lastSeen?.toDate ? format(admin.lastSeen.toDate(), 'h:mm a, MMM d') : 'Active now'}</span>
                          </div>
                          {!admin.displayName && <span>• {admin.email}</span>}
                        </div>
                      </div>
                    </div>
                    <div className="opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                      <span className="bg-white/10 text-[9px] px-2 py-1 rounded-full font-bold uppercase tracking-tighter">UID: {admin.id.slice(0, 8)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
            
            <div className="mt-8 pt-6 border-t border-white/10">
              <div className="flex items-center justify-between">
                <div className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Security Audit</div>
                <div className="text-[10px] font-black text-indigo-400 uppercase tracking-widest bg-indigo-400/10 px-2 py-0.5 rounded">Enabled</div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
