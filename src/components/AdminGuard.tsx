import React, { useEffect, useState } from 'react';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { GoogleAuthProvider, signInWithPopup, onAuthStateChanged, User, signOut } from 'firebase/auth';
import { doc, setDoc, getDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { LogIn, Store, AlertCircle, LogOut } from 'lucide-react';
import { motion } from 'motion/react';

const ADMIN_EMAILS = ["butchh246@gmail.com", "toyo8269@gmail.com", "thaesuhtwe2008@gmail.com"];

export function AdminGuard({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    return onAuthStateChanged(auth, async (u) => {
      if (u && ADMIN_EMAILS.includes(u.email || '')) {
        // Ensure admin document exists in Firestore for security rules and session tracking
        try {
          const adminRef = doc(db, 'admins', u.uid);
          const adminSnap = await getDoc(adminRef);
          if (!adminSnap.exists()) {
            await setDoc(adminRef, { 
              email: u.email,
              lastSeen: serverTimestamp(),
              displayName: u.displayName || u.email?.split('@')[0] || 'Admin'
            });
          } else {
            // Update last seen
            await updateDoc(adminRef, { 
              lastSeen: serverTimestamp(),
              displayName: u.displayName || u.email?.split('@')[0] || 'Admin'
            });
          }
        } catch (error) {
          console.error("Failed to sync admin record", error);
        }
      }
      setUser(u);
      setLoading(false);
    });
  }, []);

  const handleLogin = async () => {
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
    } catch (error) {
      console.error("Login failed", error);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-50">
        <motion.div 
          animate={{ scale: [1, 1.1, 1] }}
          transition={{ repeat: Infinity, duration: 2 }}
          className="text-slate-400"
        >
          <Store size={48} />
        </motion.div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-50">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white p-8 rounded-2xl shadow-xl shadow-slate-200 w-full max-w-md text-center border border-slate-100"
        >
          <div className="w-16 h-16 bg-blue-50 rounded-2xl flex items-center justify-center mx-auto mb-6 text-blue-600">
            <Store size={32} />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mb-2">Store Admin Portal</h1>
          <p className="text-slate-500 mb-8">Please sign in with your Google account to manage the store.</p>
          <button
            onClick={handleLogin}
            className="w-full flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-white py-3 px-4 rounded-xl font-medium transition-all active:scale-95 shadow-lg shadow-slate-200"
          >
            <LogIn size={20} />
            Sign in with Google
          </button>
        </motion.div>
      </div>
    );
  }

  if (!ADMIN_EMAILS.includes(user.email || '')) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-50 px-4">
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-white p-8 rounded-2xl shadow-xl shadow-slate-200 w-full max-w-md text-center border border-red-100"
        >
          <div className="w-16 h-16 bg-red-50 rounded-2xl flex items-center justify-center mx-auto mb-6 text-red-600">
            <AlertCircle size={32} />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mb-2">Access Denied</h1>
          <p className="text-slate-500 mb-2">Logged in as: <span className="font-semibold">{user.email}</span></p>
          <p className="text-slate-500 mb-8 text-sm italic">Only authorized administrators can access this portal.</p>
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-900 py-3 px-4 rounded-xl font-medium transition-all active:scale-95"
          >
            <LogOut size={20} />
            Sign out and change account
          </button>
        </motion.div>
      </div>
    );
  }

  return <>{children}</>;
}
