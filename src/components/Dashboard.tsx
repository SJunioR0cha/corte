import { useEffect, useState } from 'react';
import { collection, query, onSnapshot, orderBy } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { Transaction, GUTTA_PERCHA_TYPES, GuttaPerchaType } from '../types';
import { formatWeight, cn } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import { AlertCircle, Loader2 } from 'lucide-react';

interface Balance {
  laminada: number;
  trifilada: number;
  refugo: number;
}

type Balances = Record<string, Balance>;

export default function Dashboard() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterMonth, setFilterMonth] = useState<string>(new Date().toISOString().substring(0, 7)); // YYYY-MM

  useEffect(() => {
    const q = query(collection(db, 'transactions'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Transaction));
      setTransactions(docs);
      setLoading(false);
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, 'transactions');
    });
    return () => unsubscribe();
  }, []);

  // Calculate balances (Absolute Stock)
  const balances: Balances = {};
  GUTTA_PERCHA_TYPES.forEach(type => {
    balances[type] = { laminada: 0, trifilada: 0, refugo: 0 };
  });

  transactions.forEach(tx => {
    const type = tx.guttaPerchaType;
    if (!balances[type]) return;

    switch (tx.movementType) {
      case 'Entrada':
        balances[type].laminada += Number(tx.weight || 0);
        break;
      case 'Saída':
        balances[type].laminada -= Number(tx.weight || 0);
        break;
      case 'Trifilação':
        // Trifilação: Takes from Laminada, adds to Trifilada, generates scrap
        balances[type].laminada -= Number(tx.inputWeight || tx.weight || 0);
        balances[type].trifilada += Number(tx.weight || 0);
        balances[type].refugo += Number(tx.refugoWeight || 0);
        break;
      case 'Corte':
        // Corte: Takes from Trifilada, generates scrap
        balances[type].trifilada -= Number(tx.inputWeight || tx.weight || 0);
        balances[type].refugo += Number(tx.refugoWeight || 0);
        break;
      case 'Refugo':
        // Legacy or manual Refugo entries
        balances[type].refugo += Number(tx.weight || 0);
        break;
    }
  });

  const totalLaminada = Object.values(balances).reduce((a, b) => a + b.laminada, 0);
  const totalTrifilada = Object.values(balances).reduce((a, b) => a + b.trifilada, 0);
  const totalScrap = Object.values(balances).reduce((a, b) => a + b.refugo, 0);

  // Filtered Production for the month
  const monthlyTransactions = transactions.filter(tx => {
    if (!tx.date) return false;
    // tx.date is DD/MM/YYYY, filterMonth is YYYY-MM
    const parts = tx.date.split('/');
    if (parts.length !== 3) return false;
    const txMonth = `${parts[2]}-${parts[1]}`;
    return txMonth === filterMonth;
  });

  const monthlyLaminadaIn = monthlyTransactions.filter(t => t.movementType === 'Entrada').reduce((a, b) => a + (b.weight || 0), 0);
  const monthlyTrifiladaOut = monthlyTransactions.filter(t => t.movementType === 'Trifilação').reduce((a, b) => a + (b.weight || 0), 0);
  const monthlyCorteOut = monthlyTransactions.filter(t => t.movementType === 'Corte').reduce((a, b) => a + (b.weight || 0), 0);
  const monthlyScrap = monthlyTransactions.reduce((acc, t) => acc + (t.refugoWeight || (t.movementType === 'Refugo' ? t.weight : 0)), 0);

  // Alerts logic
  const alerts: { type: 'warning' | 'danger', msg: string }[] = [];
  Object.entries(balances).forEach(([type, bal]) => {
    if (bal.laminada < 5 && bal.laminada > 0) alerts.push({ type: 'warning', msg: `${type}: Laminada abaixo de 5.000 KG (${formatWeight(bal.laminada)})` });
    if (bal.trifilada < 5 && bal.trifilada > 0) alerts.push({ type: 'warning', msg: `${type}: Trifilada abaixo de 5.000 KG (${formatWeight(bal.trifilada)})` });
    if (bal.refugo > 5) alerts.push({ type: 'danger', msg: `${type}: Refugo acima de 5.000 KG (${formatWeight(bal.refugo)})` });
  });

  if (loading) return (
    <div className="flex h-64 items-center justify-center">
      <Loader2 className="w-8 h-8 text-[#ED8936] animate-spin" />
    </div>
  );

  return (
    <div className="space-y-12">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <div className="h-10 w-1.5 bg-[#ED8936] rounded-full" />
            <h1 className="text-4xl font-extrabold text-[#2D3748] tracking-tight">PAINEL GERAL</h1>
          </div>
        </div>
        
        <div className="flex flex-col gap-2">
          <label className="text-[10px] font-black text-[#A0AEC0] uppercase tracking-widest px-1">Filtrar por Mês (Produção)</label>
          <input
            type="month"
            value={filterMonth}
            onChange={(e) => setFilterMonth(e.target.value)}
            className="px-6 py-3 bg-white border border-[#E2E8F0] rounded-2xl font-bold text-[#2D3748] shadow-sm outline-none focus:border-[#ED8936] transition-all"
          />
        </div>
      </header>

      {/* Alerts Section */}
      <AnimatePresence>
        {alerts.length > 0 && (
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
          >
            {alerts.map((alert, idx) => (
              <div key={idx} className={cn(
                "p-4 rounded-2xl flex items-center gap-3 font-bold text-[11px] uppercase tracking-wider",
                alert.type === 'danger' ? "bg-red-50 text-red-600 border border-red-100" : "bg-orange-50 text-orange-600 border border-orange-100"
              )}>
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                {alert.msg}
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Resumo do Mês Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        <StatCard 
          label={`Laminada Entrou (${filterMonth})`} 
          value={formatWeight(monthlyLaminadaIn)} 
          color="bg-blue-50/80" 
        />
        <StatCard 
          label={`Trifilada Produzida (${filterMonth})`} 
          value={formatWeight(monthlyTrifiladaOut)} 
          color="bg-green-50/80" 
        />
        <StatCard 
          label={`Refugo Gerado (${filterMonth})`} 
          value={formatWeight(monthlyScrap)} 
          color="bg-red-50/80" 
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Production Stats for Selected Month */}
        <div className="bg-white p-8 rounded-[40px] border border-[#E2E8F0] shadow-xl space-y-6 flex flex-col">
          <div className="flex flex-col gap-4">
            <h3 className="text-xl font-bold text-[#2D3748]">Histórico do Mês ({filterMonth})</h3>
          </div>
          
          <div className="flex-1 overflow-y-auto max-h-[300px] pr-2 custom-scrollbar">
            <div className="space-y-3">
              {monthlyTransactions
                .map((tx, idx) => (
                  <div key={tx.id || idx} className="flex items-center justify-between p-4 bg-[#F7FAFC] rounded-2xl border border-transparent hover:border-blue-200 transition-all">
                    <div className="flex flex-col min-w-[80px]">
                      <span className="text-[9px] font-black text-[#A0AEC0] uppercase tracking-widest">Tipo</span>
                      <span className={cn(
                        "font-bold text-xs uppercase p-1 rounded-lg text-center",
                        tx.movementType === 'Entrada' ? "bg-blue-100 text-blue-700" :
                        tx.movementType === 'Trifilação' ? "bg-green-100 text-green-700" :
                        tx.movementType === 'Corte' ? "bg-purple-100 text-purple-700" :
                        "bg-gray-100 text-gray-700"
                      )}>{tx.movementType}</span>
                    </div>
                    <div className="flex flex-col">
                      <span className="text-[9px] font-black text-[#A0AEC0] uppercase tracking-widest">Data</span>
                      <span className="font-bold text-[#2D3748] text-sm">{tx.date}</span>
                    </div>
                    <div className="flex flex-col items-end min-w-[70px]">
                      <span className="text-[9px] font-black text-[#A0AEC0] uppercase tracking-widest">Peso</span>
                      <span className="font-black text-[#2D3748] text-sm">{formatWeight(tx.weight)}</span>
                      {tx.refugoWeight && tx.refugoWeight > 0 && (
                        <span className="text-[8px] font-black text-red-500">Ref: {formatWeight(tx.refugoWeight)}</span>
                      )}
                    </div>
                  </div>
                ))}
              {monthlyTransactions.length === 0 && (
                <div className="text-center py-12 text-[#A0AEC0] font-medium text-sm">
                  Nenhuma entrada registrada neste mês.
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="bg-white p-8 rounded-[40px] border border-[#E2E8F0] shadow-xl space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-xl font-bold text-[#2D3748]">Estoque Total Acumulado</h3>
            <span className="text-[10px] font-black text-[#A0AEC0] uppercase tracking-widest">Saldo Absoluto</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-[#F8FAFC]">
                  <th className="px-4 py-3 text-[9px] font-black text-[#718096] uppercase tracking-widest">Tipo</th>
                  <th className="px-4 py-3 text-[9px] font-black text-[#718096] uppercase tracking-widest">Laminada</th>
                  <th className="px-4 py-3 text-[9px] font-black text-[#718096] uppercase tracking-widest">Trifilada</th>
                  <th className="px-4 py-3 text-[9px] font-black text-[#718096] uppercase tracking-widest">Refugo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {GUTTA_PERCHA_TYPES.map(type => (
                  <tr key={type} className="hover:bg-orange-50/20 transition-colors">
                    <td className="px-4 py-3 text-xs font-bold text-[#2D3748]">{type}</td>
                    <td className="px-4 py-3 text-xs font-mono font-medium text-[#4A5568]">{formatWeight(balances[type]?.laminada || 0)}</td>
                    <td className="px-4 py-3 text-xs font-mono font-medium text-[#4A5568]">{formatWeight(balances[type]?.trifilada || 0)}</td>
                    <td className={cn(
                      "px-4 py-3 text-xs font-mono font-extrabold",
                      (balances[type]?.refugo || 0) > 5 ? "text-red-500" : "text-[#718096]"
                    )}>
                      {formatWeight(balances[type]?.refugo || 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, color }: any) {
  return (
    <div className={cn(
      "p-8 rounded-[40px] border shadow-xl flex flex-col gap-2 group transition-all hover:translate-y-[-4px]",
      color ? `${color} border-transparent` : "bg-white border-[#E2E8F0] shadow-gray-100/50 hover:border-[#ED8936]"
    )}>
      <div>
        <p className={cn(
          "text-[10px] font-black uppercase tracking-[0.2em] mb-2",
          color ? "text-[#2D3748]/50" : "text-[#A0AEC0]"
        )}>{label}</p>
        <p className="text-3xl font-black text-[#2D3748] tracking-tight">{value}</p>
      </div>
    </div>
  );
}
