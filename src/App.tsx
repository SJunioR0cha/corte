/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { auth, db } from './lib/firebase';
import { 
  onAuthStateChanged, 
  signInWithPopup, 
  GoogleAuthProvider,
  signOut,
  User
} from 'firebase/auth';
import { 
  LayoutDashboard, 
  PlusCircle, 
  Settings, 
  LogOut,
  ChevronRight,
  Loader2,
  Package,
  Scissors,
  ArrowRightCircle,
  Users,
  FileText
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import Dashboard from './components/Dashboard';
import TransactionForm from './components/TransactionForm';
import CorteForm from './components/CorteForm';
import EmployeesManagement from './components/EmployeesManagement';
import TipsRegistration from './components/TipsRegistration';
import Reports from './components/Reports';
import { cn } from './lib/utils';
import { doc, getDocFromServer } from 'firebase/firestore';

type View = 'dashboard' | 'transaction' | 'tips' | 'trifilacao' | 'corte' | 'employees' | 'reports';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentView, setCurrentView] = useState<View>('dashboard');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
      if (u) {
        testConnection();
      }
    });
    return () => unsubscribe();
  }, []);

  async function testConnection() {
    try {
      await getDocFromServer(doc(db, 'test', 'connection'));
    } catch (err: any) {
      if (err.message?.includes('offline')) {
        setError("Erro de conexão. Verifique se o Firebase está configurado corretamente.");
      }
    }
  }

  const login = async () => {
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (err: any) {
      console.error(err);
      setError("Erro ao fazer login: " + err.message);
    }
  };

  const logout = () => signOut(auth);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-[#FDFCFB]">
        <Loader2 className="w-8 h-8 animate-spin text-[#ED8936]" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-[#FDFCFB] p-4 text-center">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-md w-full bg-white p-12 rounded-3xl shadow-xl border border-gray-100"
        >
          <div className="bg-[#FFF5F0] w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-8">
            <Package className="w-10 h-10 text-[#ED8936]" />
          </div>
          <h1 className="text-4xl font-bold mb-4 tracking-tight text-[#2D3748]">Corte e Pesagem</h1>
          <p className="text-[#718096] mb-8 leading-relaxed font-medium">Controle de tipos de Gutta Percha, trifilação e corte.</p>
          <button
            onClick={login}
            className="w-full py-4 px-6 bg-[#ED8936] hover:bg-[#DD6B20] text-white rounded-2xl font-bold text-lg shadow-lg shadow-orange-200 transition-all active:scale-[0.98] flex items-center justify-center gap-3"
          >
            Entrar com Google
            <PlusCircle className="w-5 h-5" />
          </button>
          {error && <p className="mt-6 text-red-500 font-medium text-sm">{error}</p>}
        </motion.div>
      </div>
    );
  }

  const NavItem = ({ label, view }: { label: string, view: View }) => (
    <button
      onClick={() => setCurrentView(view)}
      className={cn(
        "flex items-center justify-between px-6 py-4 rounded-2xl w-full transition-all group active:scale-[0.98]",
        currentView === view 
          ? "bg-[#2D3748] text-white shadow-lg" 
          : "hover:bg-[#ED8936]/10 text-[#4A5568]"
      )}
    >
      <div className="flex items-center gap-4">
        <span className="font-bold text-base tracking-wide">{label}</span>
      </div>
    </button>
  );

  return (
    <div className="flex min-h-screen bg-[#F7FAFC]">
      {/* Sidebar */}
      <aside className="w-80 bg-white border-r border-[#E2E8F0] flex flex-col p-8 fixed h-full shadow-sm z-10">
        <div className="flex items-center gap-4 mb-12 px-2">
          {/* Logo or empty space */}
        </div>

        <nav className="space-y-3 flex-1 overflow-y-auto pr-2 custom-scrollbar">
          <NavItem label="PAINEL GERAL" view="dashboard" />
          <NavItem label="Laminada" view="transaction" />
          <NavItem label="Trifilada" view="trifilacao" />
          <NavItem label="Corte" view="corte" />
          <div className="my-6 border-t border-[#EDF2F7]" />
          <NavItem label="Relatórios" view="reports" />
          <NavItem label="Funcionários" view="employees" />
          <NavItem label="Cadastro de Pontas" view="tips" />
        </nav>

        <div className="pt-8 border-t border-[#EDF2F7]">
          <div className="flex items-center gap-4 px-4 mb-8">
            <img src={user.photoURL || ''} className="w-12 h-12 rounded-2xl bg-[#E2E8F0] shadow-inner" alt="Avatar" />
            <div className="flex-1 overflow-hidden">
              <p className="font-bold text-sm text-[#2D3748] truncate">{user.displayName}</p>
              <p className="text-xs font-bold text-[#ED8936] truncate">{user.email}</p>
            </div>
          </div>
          <button
            onClick={logout}
            className="flex items-center justify-center w-full px-6 py-4 text-[#E53E3E] hover:bg-red-50 rounded-2xl transition-colors font-bold text-base group"
          >
            Sair do Sistema
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 ml-80 p-12">
        <div className="max-w-6xl mx-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentView}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              {currentView === 'dashboard' && <Dashboard />}
              {currentView === 'transaction' && <TransactionForm onComplete={() => setCurrentView('dashboard')} />}
              {currentView === 'trifilacao' && <TransactionForm fixedMoveType="Trifilação" onComplete={() => setCurrentView('dashboard')} />}
              {currentView === 'corte' && <CorteForm onComplete={() => setCurrentView('dashboard')} />}
              {currentView === 'employees' && <EmployeesManagement />}
              {currentView === 'tips' && <TipsRegistration />}
              {currentView === 'reports' && <Reports />}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}
