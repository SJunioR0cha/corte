import { useState, useEffect } from 'react';
import { collection, query, getDocs, where, orderBy } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { Transaction, Employee, GuttaTip, GUTTA_PERCHA_TYPES } from '../types';
import { formatWeight, cn } from '../lib/utils';
import { 
  FileText, 
  Calendar, 
  Users, 
  Scissors, 
  ArrowRightCircle, 
  TrendingUp,
  Download,
  Loader2,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export default function Reports() {
  const [activeReport, setActiveReport] = useState<'corte' | 'trifilacao'>('corte');
  const [filterMonth, setFilterMonth] = useState<string>(new Date().toISOString().substring(0, 7));
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
      setLoading(true);
      try {
        const trSnap = await getDocs(query(collection(db, 'transactions'), orderBy('date', 'desc')));
        const empSnap = await getDocs(collection(db, 'employees'));
        
        setTransactions(trSnap.docs.map(d => ({ id: d.id, ...d.data() } as Transaction)));
        setEmployees(empSnap.docs.map(d => ({ id: d.id, ...d.data() } as Employee)));
      } catch (err: any) {
        handleFirestoreError(err, OperationType.GET, 'reports');
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, []);

  const monthlyTransactions = transactions.filter(t => t.date?.startsWith(filterMonth));

  return (
    <div className="space-y-10">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-2">
          <h1 className="text-4xl font-extrabold text-[#2D3748] tracking-tight">Relatórios de Produção</h1>
          <p className="text-[#718096] font-medium leading-relaxed">Analise o desempenho e a produtividade por período.</p>
        </div>
        
        <div className="flex flex-col gap-2">
          <label className="text-[10px] font-black text-[#A0AEC0] uppercase tracking-widest px-1">Selecione o Mês</label>
          <input
            type="month"
            value={filterMonth}
            onChange={(e) => setFilterMonth(e.target.value)}
            className="px-6 py-3 bg-white border border-[#E2E8F0] rounded-2xl font-bold text-[#2D3748] shadow-sm outline-none focus:border-[#ED8936] transition-all"
          />
        </div>
      </header>

      {/* Report Switcher */}
      <div className="flex p-1.5 bg-[#EDF2F7] rounded-[24px] w-fit">
        <button
          onClick={() => setActiveReport('corte')}
          className={cn(
            "px-8 py-3 rounded-2xl font-bold text-sm transition-all flex items-center gap-2",
            activeReport === 'corte' ? "bg-white text-[#2D3748] shadow-md" : "text-[#718096] hover:text-[#4A5568]"
          )}
        >
          <Scissors className="w-4 h-4" />
          Relatório de Corte
        </button>
        <button
          onClick={() => setActiveReport('trifilacao')}
          className={cn(
            "px-8 py-3 rounded-2xl font-bold text-sm transition-all flex items-center gap-2",
            activeReport === 'trifilacao' ? "bg-white text-[#2D3748] shadow-md" : "text-[#718096] hover:text-[#4A5568]"
          )}
        >
          <ArrowRightCircle className="w-4 h-4" />
          Relatório de Trifilação
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="w-10 h-10 animate-spin text-[#ED8936]" />
        </div>
      ) : (
        <AnimatePresence mode="wait">
          {activeReport === 'corte' ? (
            <CorteReport 
              key="corte"
              transactions={monthlyTransactions.filter(t => t.movementType === 'Corte')}
              employees={employees}
            />
          ) : (
            <TrifilacaoReport 
              key="trifilacao"
              transactions={monthlyTransactions.filter(t => t.movementType === 'Trifilação')}
              allTransactions={monthlyTransactions}
            />
          )}
        </AnimatePresence>
      )}
    </div>
  );
}

function CorteReport({ transactions, employees }: { transactions: Transaction[], employees: Employee[], key?: string }) {
  // Aggregates
  const totalCorteWeight = transactions.reduce((acc, t) => acc + (t.inputWeight || t.weight || 0), 0);
  
  // Group by Employee
  const byEmployee = employees.map(emp => {
    const empTx = transactions.filter(t => t.employeeId === emp.id);
    const weight = empTx.reduce((acc, t) => acc + (t.inputWeight || t.weight || 0), 0);
    return { name: emp.name, weight, count: empTx.length };
  }).filter(e => e.count > 0).sort((a, b) => b.weight - a.weight);

  // Group by Tip
  const byTip: Record<string, number> = {};
  transactions.forEach(tx => {
    tx.items?.forEach(item => {
      byTip[item.name] = (byTip[item.name] || 0) + item.weight;
    });
  });
  const sortedTips = Object.entries(byTip).sort((a, b) => b[1] - a[1]);

  // Group by Day and Tip
  const byDayAndTip: Record<string, Record<string, number>> = {};
  transactions.forEach(tx => {
    if (!tx.date) return;
    if (!byDayAndTip[tx.date]) byDayAndTip[tx.date] = {};
    tx.items?.forEach(item => {
      byDayAndTip[tx.date][item.name] = (byDayAndTip[tx.date][item.name] || 0) + item.weight;
    });
  });

  const sortedDays = Object.keys(byDayAndTip).sort((a, b) => b.localeCompare(a));

  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }} 
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      className="space-y-10"
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {/* By Employee */}
        <div className="bg-white p-8 rounded-[40px] border border-[#E2E8F0] shadow-xl space-y-6">
          <h3 className="text-xl font-bold text-[#2D3748] flex items-center gap-3">
            <Users className="w-5 h-5 text-[#ED8936]" />
            Produção por Funcionário
          </h3>
          <div className="space-y-4">
            {byEmployee.map((emp, i) => (
              <div key={i} className="flex items-center justify-between p-4 bg-[#F7FAFC] rounded-2xl border border-transparent hover:border-[#ED8936]/20 transition-all">
                <div className="flex flex-col">
                  <span className="text-[10px] font-black text-[#A0AEC0] uppercase tracking-widest">Funcionário</span>
                  <span className="font-bold text-[#2D3748]">{emp.name}</span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] font-black text-[#A0AEC0] uppercase tracking-widest block">Peso Total</span>
                  <span className="font-black text-[#2D3748] text-lg">{formatWeight(emp.weight)}</span>
                </div>
              </div>
            ))}
            {byEmployee.length === 0 && <p className="text-center py-6 text-[#A0AEC0] italic">Sem dados registrados.</p>}
          </div>
        </div>

        {/* Totals Summary */}
        <div className="bg-[#2D3748] p-10 rounded-[40px] shadow-2xl text-white flex flex-col justify-center gap-6">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.3em] text-[#718096] mb-2">Peso Total de Corte (Mês)</p>
            <p className="text-5xl font-black text-[#ED8936] tracking-tight">{formatWeight(totalCorteWeight)}</p>
          </div>
          <div className="grid grid-cols-2 gap-4 pt-6 border-t border-white/10">
            <div>
              <p className="text-[10px] font-black uppercase text-[#718096] mb-1">Operações</p>
              <p className="text-xl font-black">{transactions.length}</p>
            </div>
            <div>
              <p className="text-[10px] font-black uppercase text-[#718096] mb-1">Média/Op</p>
              <p className="text-xl font-black">
                {transactions.length > 0 ? formatWeight(totalCorteWeight / transactions.length) : '0,000'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Tip Summary for Month */}
      <div className="bg-white p-10 rounded-[40px] border border-[#E2E8F0] shadow-xl space-y-8">
        <h3 className="text-xl font-bold text-[#2D3748] flex items-center gap-3">
          <FileText className="w-5 h-5 text-[#ED8936]" />
          Total de Pontas Produzidas (Mês)
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {sortedTips.map(([name, weight], i) => (
            <div key={i} className="flex flex-col gap-1 p-6 bg-[#F7FAFC] rounded-3xl border border-transparent hover:border-[#ED8936]/20 transition-all group">
              <span className="text-[10px] font-black text-[#A0AEC0] uppercase tracking-widest truncate group-hover:text-[#ED8936] transition-colors" title={name}>
                {name}
              </span>
              <span className="text-2xl font-black text-[#2D3748]">{formatWeight(weight)}</span>
            </div>
          ))}
          {sortedTips.length === 0 && (
            <div className="col-span-full py-10 text-center text-[#A0AEC0] italic">
              Nenhuma ponta registrada para o período selecionado.
            </div>
          )}
        </div>
      </div>

      {/* Daily Breakdown */}
      <div className="bg-white p-10 rounded-[40px] border border-[#E2E8F0] shadow-xl space-y-8">
        <h3 className="text-xl font-bold text-[#2D3748] flex items-center gap-3">
          <Calendar className="w-5 h-5 text-[#ED8936]" />
          Produção de Pontas por Dia
        </h3>
        
        <div className="space-y-8">
          {sortedDays.map(date => (
            <div key={date} className="space-y-4">
              <div className="flex items-center gap-4 bg-[#F7FAFC] px-6 py-3 rounded-[20px] w-fit">
                <span className="font-black text-[#2D3748] text-sm">{date}</span>
                <div className="h-4 w-px bg-[#E2E8F0]" />
                <span className="text-xs font-bold text-[#718096] uppercase tracking-widest">
                  Total Dia: {formatWeight(Object.values(byDayAndTip[date]).reduce((a, b) => a + b, 0))}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {Object.entries(byDayAndTip[date]).map(([tip, weight], idx) => (
                  <div key={idx} className="p-5 border border-[#E2E8F0] rounded-2xl space-y-1 hover:border-[#ED8936]/30 transition-all">
                    <p className="text-[10px] font-black text-[#A0AEC0] uppercase tracking-widest truncate" title={tip}>{tip}</p>
                    <p className="text-lg font-black text-[#2D3748]">{formatWeight(weight)}</p>
                  </div>
                ))}
              </div>
            </div>
          ))}
          {sortedDays.length === 0 && (
             <div className="text-center py-20 border-2 border-dashed border-[#EDF2F7] rounded-[32px] text-[#A0AEC0]">
               Nenhum dado detalhado de corte encontrado.
             </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}

function TrifilacaoReport({ transactions }: { transactions: Transaction[], allTransactions: Transaction[], key?: string }) {
  // transactions are type 'Trifilação'
  
  const dailyStats: Record<string, { produced: number, taken: number, scrap: number }> = {};
  
  transactions.forEach(tx => {
    if (!tx.date) return;
    if (!dailyStats[tx.date]) dailyStats[tx.date] = { produced: 0, taken: 0, scrap: 0 };
    
    dailyStats[tx.date].produced += tx.weight;
    
    // Use stored fields if available (from new version), else try to find/calculate
    const scrap = tx.refugoWeight || 0;
    const taken = tx.inputWeight || (tx.weight + scrap);
    
    dailyStats[tx.date].scrap += scrap;
    dailyStats[tx.date].taken += taken;
  });

  const totalProduced = Object.values(dailyStats).reduce((a, b) => a + b.produced, 0);
  const totalTaken = Object.values(dailyStats).reduce((a, b) => a + b.taken, 0);
  const totalScrap = Object.values(dailyStats).reduce((a, b) => a + b.scrap, 0);

  const sortedDays = Object.keys(dailyStats).sort((a, b) => b.localeCompare(a));

  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }} 
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      className="space-y-10"
    >
      {/* Trifilacao Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        <div className="bg-white p-8 rounded-[40px] border border-[#E2E8F0] shadow-xl space-y-2">
          <p className="text-[10px] font-black text-[#A0AEC0] uppercase tracking-widest">Total Trifilado</p>
          <p className="text-3xl font-black text-[#2D3748]">{formatWeight(totalProduced)}</p>
        </div>
        <div className="bg-white p-8 rounded-[40px] border border-[#E2E8F0] shadow-xl space-y-2">
          <p className="text-[10px] font-black text-[#A0AEC0] uppercase tracking-widest">Total Retirado Laminada</p>
          <p className="text-3xl font-black text-[#3182CE]">{formatWeight(totalTaken)}</p>
        </div>
        <div className="bg-white p-8 rounded-[40px] border border-[#E2E8F0] shadow-xl space-y-2">
          <p className="text-[10px] font-black text-[#A0AEC0] uppercase tracking-widest">Total Refugo / Retalho</p>
          <p className="text-3xl font-black text-[#E53E3E]">{formatWeight(totalScrap)}</p>
        </div>
      </div>

      {/* Daily Table */}
      <div className="bg-white rounded-[40px] border border-[#E2E8F0] shadow-xl overflow-hidden">
        <div className="p-10 border-b border-[#F1F5F9] flex items-center justify-between">
          <h3 className="text-xl font-bold text-[#2D3748]">Produção Diária de Trifilação</h3>
          <div className="text-[10px] font-black text-[#A0AEC0] uppercase tracking-widest px-4 py-1.5 bg-[#F8FAFC] rounded-full">Kgs Acumulados por dia</div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-[#F8FAFC]">
                <th className="px-10 py-5 text-[10px] font-black text-[#718096] uppercase tracking-widest">Data</th>
                <th className="px-10 py-5 text-[10px] font-black text-[#718096] uppercase tracking-widest">Retirado Laminada</th>
                <th className="px-10 py-5 text-[10px] font-black text-[#718096] uppercase tracking-widest">Produzido Trifilada</th>
                <th className="px-10 py-5 text-[10px] font-black text-[#718096] uppercase tracking-widest">Refugo / Retalho</th>
                <th className="px-10 py-5 text-[10px] font-black text-[#718096] uppercase tracking-widest">Eficiência</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {sortedDays.map(date => {
                const day = dailyStats[date];
                const efficiency = day.taken > 0 ? (day.produced / day.taken) * 100 : 0;
                return (
                  <tr key={date} className="hover:bg-orange-50/20 transition-colors">
                    <td className="px-10 py-6 font-bold text-[#2D3748]">{date}</td>
                    <td className="px-10 py-6 font-mono text-sm font-medium text-[#4A5568]">{formatWeight(day.taken)}</td>
                    <td className="px-10 py-6 font-mono text-sm font-black text-[#2D3748]">{formatWeight(day.produced)}</td>
                    <td className="px-10 py-6 font-mono text-sm font-bold text-red-500">{formatWeight(day.scrap)}</td>
                    <td className="px-10 py-6">
                      <div className="flex items-center gap-3">
                        <div className="w-16 h-2 bg-[#EDF2F7] rounded-full overflow-hidden">
                          <div 
                            className="h-full bg-green-500 transition-all" 
                            style={{ width: `${Math.min(100, efficiency)}%` }} 
                          />
                        </div>
                        <span className="text-xs font-black text-[#2D3748]">{efficiency.toFixed(1)}%</span>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {sortedDays.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-10 py-20 text-center text-[#A0AEC0] font-medium italic">
                    Nenhuma produção de trifilação registrada neste período.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </motion.div>
  );
}
