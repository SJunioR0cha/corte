import { useEffect, useState } from 'react';
import React from 'react';
import { collection, query, orderBy, onSnapshot, addDoc, serverTimestamp, getDocs, where, limit, deleteDoc, doc } from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from '../lib/firebase';
import { GuttaPerchaType, GUTTA_PERCHA_TYPES, GuttaTip, Employee, Transaction } from '../types';
import { formatWeight, cn } from '../lib/utils';
import { 
  Package, 
  Users, 
  Scale, 
  Plus, 
  Trash2, 
  Calculator, 
  Save, 
  Loader2, 
  AlertCircle,
  Scissors,
  History,
  Calendar,
  Hash,
  Pencil
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface ProductionItem {
  tipId: string;
  name: string;
  weight: string;
}

export default function CorteForm({ onComplete }: { onComplete: () => void }) {
  const [lotNumber, setLotNumber] = useState<string>('');
  const [availableLots, setAvailableLots] = useState<string[]>([]);
  const [date, setDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [gpType, setGpType] = useState<GuttaPerchaType>('Gutta Percha Normal');
  const [employeeId, setEmployeeId] = useState<string>('');
  const [inputWeight, setInputWeight] = useState<string>('');
  const [productionItems, setProductionItems] = useState<ProductionItem[]>([]);
  const [balances, setBalances] = useState<Record<string, number>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  
  const [tips, setTips] = useState<GuttaTip[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [history, setHistory] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Clear production items when GP Type changes to prevent mixed types
  useEffect(() => {
    setProductionItems([]);
  }, [gpType]);

  // Load data
  useEffect(() => {
    setHistoryLoading(true);
    // 监听历史记录
    const qHistory = query(
      collection(db, 'transactions'),
      where('movementType', '==', 'Corte'),
      limit(200)
    );
    const unsubscribeHistory = onSnapshot(qHistory, (snapshot) => {
      console.log("Corte history snapshot for", gpType, ":", snapshot.size, "docs");
      const docs = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Transaction));
      docs.sort((a, b) => {
        const timeA = a.createdAt?.toMillis?.() || new Date(a.date || 0).getTime();
        const timeB = b.createdAt?.toMillis?.() || new Date(b.date || 0).getTime();
        return timeB - timeA;
      });
      setHistory(docs.slice(0, 20));
      setHistoryLoading(false);
    }, (err) => {
      console.error("Error watching history:", err);
      setError("Erro ao carregar histórico: " + err.message);
      setHistoryLoading(false);
    });

    // 监听余额和批次 (实时)
    const unsubscribeEverything = onSnapshot(collection(db, 'transactions'), (snapshot) => {
      const lots = new Set<string>();
      const newBalances: Record<string, number> = {};
      GUTTA_PERCHA_TYPES.forEach(t => newBalances[t] = 0);

      snapshot.docs.forEach(doc => {
        const data = doc.data() as Transaction;
        
        if (data.movementType === 'Entrada' && data.lotNumber) {
          lots.add(data.lotNumber);
        }

        const type = data.guttaPerchaType;
        if (newBalances[type] !== undefined) {
          switch (data.movementType) {
            case 'Trifilação': 
              // Trifilação adds to Trifilada stock
              newBalances[type] += data.weight; 
              break;
            case 'Corte': 
              // Corte subtracts total input from Trifilada stock
              newBalances[type] -= (data.inputWeight || data.weight); 
              break;
          }
        }
      });

      setAvailableLots(Array.from(lots).sort());
      setBalances(newBalances);
    });

    const unsubscribeTips = onSnapshot(query(collection(db, 'tips')), (snap) => {
      setTips(snap.docs.map(d => ({ id: d.id, ...d.data() } as GuttaTip)));
    });
    const unsubscribeEmps = onSnapshot(query(collection(db, 'employees')), (snap) => {
      setEmployees(snap.docs.map(d => ({ id: d.id, ...d.data() } as Employee)).filter(e => e.active));
    });

    return () => {
      unsubscribeHistory();
      unsubscribeEverything();
      unsubscribeTips();
      unsubscribeEmps();
    };
  }, [gpType]);

  const totalInput = parseFloat(inputWeight.replace(',', '.')) || 0;
  const totalProduction = productionItems.reduce((acc, item) => acc + (parseFloat(item.weight.replace(',', '.')) || 0), 0);
  const refugoWeight = Math.max(0, totalInput - totalProduction);

  const addProductionItem = () => {
    setProductionItems([...productionItems, { tipId: '', name: '', weight: '' }]);
  };

  const removeItem = (index: number) => {
    setProductionItems(productionItems.filter((_, i) => i !== index));
  };

  const updateItem = (index: number, field: keyof ProductionItem, value: string) => {
    const newItems = [...productionItems];
    newItems[index] = { ...newItems[index], [field]: value };
    
    if (field === 'tipId') {
      const tip = tips.find(t => t.id === value);
      if (tip) {
        newItems[index].name = `${tip.productName} - ${tip.name}`;
      }
    }
    
    setProductionItems(newItems);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser) return;
    if (!employeeId) return setError("Selecione um funcionário.");
    if (totalInput <= 0) return setError("Informe o peso bruto de entrada.");
    if (productionItems.some(i => !i.tipId || !i.weight)) return setError("Preencha todas as pontas cortadas.");

    setLoading(true);
    setError(null);

    const path = 'transactions';
    try {
      // If editing, delete the old record first
      if (editingId) {
        await deleteDoc(doc(db, path, editingId));
      }

      // Register the specialized Corte transaction
      await addDoc(collection(db, path), {
        lotNumber,
        date,
        guttaPerchaType: gpType,
        movementType: 'Corte',
        weight: totalInput, // Stock reduction
        inputWeight: totalInput,
        outputWeight: totalProduction,
        refugoWeight: refugoWeight,
        employeeId,
        items: productionItems.map(i => ({
          tipId: i.tipId,
          name: i.name,
          weight: parseFloat(i.weight.replace(',', '.'))
        })),
        createdAt: serverTimestamp(),
        userId: auth.currentUser.uid
      });

      onComplete();
      // Reset form
      setEditingId(null);
      setLotNumber('');
      setInputWeight('');
      setProductionItems([]);
    } catch (err: any) {
      handleFirestoreError(err, OperationType.WRITE, 'transactions');
    } finally {
      setLoading(false);
    }
  };

  async function fetchHistory() {
    setHistoryLoading(true);
    try {
      const q = query(
        collection(db, 'transactions'),
        where('movementType', '==', 'Corte'),
        orderBy('createdAt', 'desc'),
        limit(20)
      );
      const snapshot = await getDocs(q);
      setHistory(snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Transaction)));
    } catch (err) {
      console.error("Error fetching history:", err);
    } finally {
      setHistoryLoading(false);
    }
  }

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleDelete = async (id: string) => {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      // Auto-reset confirmation after 3 seconds
      setTimeout(() => setConfirmDeleteId(prev => prev === id ? null : prev), 3000);
      return;
    }

    setDeletingId(id);
    try {
      await deleteDoc(doc(db, 'transactions', id));
      setConfirmDeleteId(null);
    } catch (err: any) {
      console.error("Delete error:", err);
      setError("Erro ao excluir corte: " + (err.message || "Permissão negada"));
      handleFirestoreError(err, OperationType.DELETE, 'transactions');
    } finally {
      setDeletingId(null);
    }
  };

  const handleEdit = (tx: Transaction) => {
    setEditingId(tx.id || null);
    setLotNumber(tx.lotNumber || '');
    setDate(tx.date || new Date().toISOString().split('T')[0]);
    setGpType(tx.guttaPerchaType as GuttaPerchaType);
    setEmployeeId(tx.employeeId || '');
    setInputWeight(tx.inputWeight ? tx.inputWeight.toString().replace('.', ',') : '');
    
    if (tx.items) {
      setProductionItems(tx.items.map(item => ({
        tipId: item.tipId,
        name: item.name,
        weight: item.weight.toString().replace('.', ',')
      })));
    } else {
      setProductionItems([]);
    }
    
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const filteredTips = tips
    .filter(t => t.guttaPerchaType === gpType && t.status !== 'Inativa')
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="max-w-4xl mx-auto space-y-12">
      <header className="flex flex-col gap-2">
        <h1 className="text-4xl font-extrabold text-[#2D3748] tracking-tight">
          {editingId ? 'Editar Corte' : 'Painel de Corte'}
        </h1>
        <p className="text-[#718096] font-medium leading-relaxed">
          {editingId ? 'Altere os dados abaixo para atualizar o registro de corte.' : 'Processe a retirada de material e a produção de pontas.'}
        </p>
      </header>

      <form onSubmit={handleSubmit} className="space-y-10">
        {editingId && (
          <div className="flex items-center justify-between p-6 bg-orange-50 border-2 border-orange-100 rounded-[32px]">
            <div className="flex items-center gap-3 text-orange-600 font-bold">
              <AlertCircle className="w-5 h-5" />
              Você está editando um registro existente.
            </div>
            <button 
              type="button" 
              onClick={() => {
                setEditingId(null);
                setLotNumber('');
                setInputWeight('');
                setProductionItems([]);
              }}
              className="text-xs font-black uppercase tracking-widest text-[#718096] hover:text-[#2D3748] px-4 py-2 bg-white rounded-xl shadow-sm border border-gray-100 transition-all"
            >
              Cancelar Edição
            </button>
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="bg-white p-8 rounded-[40px] shadow-xl border border-gray-100 flex flex-col gap-2">
            <label className="text-[11px] font-black text-[#A0AEC0] uppercase tracking-widest px-1">Número do Lote</label>
            {availableLots.length > 0 ? (
              <div className="space-y-2">
                <select
                  value={availableLots.includes(lotNumber) ? lotNumber : ""}
                  onChange={(e) => setLotNumber(e.target.value)}
                  className="w-full px-6 py-4 bg-[#F7FAFC] rounded-2xl border-2 border-transparent focus:border-[#ED8936] outline-none font-black text-2xl text-[#2D3748] transition-all appearance-none cursor-pointer"
                >
                  <option value="">Selecione um Lote...</option>
                  {availableLots.map(lot => (
                    <option key={lot} value={lot}>{lot}</option>
                  ))}
                  <option value="manual">-- Digitar Manualmente --</option>
                </select>
                {(!availableLots.includes(lotNumber) && lotNumber !== "" ) && (
                  <input
                    type="text"
                    value={lotNumber === "manual" ? "" : lotNumber}
                    onChange={(e) => setLotNumber(e.target.value)}
                    placeholder="Digite o número do lote"
                    className="w-full px-6 py-4 bg-[#F7FAFC] rounded-2xl border-2 border-transparent focus:border-[#ED8936] outline-none font-bold text-lg text-[#2D3748] transition-all mt-2"
                    required
                  />
                )}
              </div>
            ) : (
              <input
                type="text"
                value={lotNumber}
                onChange={(e) => setLotNumber(e.target.value)}
                placeholder="Ex: L2024-001"
                className="w-full px-6 py-4 bg-[#F7FAFC] rounded-2xl border-2 border-transparent focus:border-[#ED8936] outline-none font-black text-2xl text-[#2D3748] transition-all"
                required
              />
            )}
          </div>
          <div className="bg-white p-8 rounded-[40px] shadow-xl border border-gray-100 flex flex-col gap-2">
            <label className="text-[11px] font-black text-[#A0AEC0] uppercase tracking-widest px-1">Data da Operação</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-6 py-4 bg-[#F7FAFC] rounded-2xl border-2 border-transparent focus:border-[#ED8936] outline-none font-black text-2xl text-[#2D3748] transition-all"
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left Column: Configuration */}
          <div className="lg:col-span-1 space-y-8">
            <div className="bg-white p-8 rounded-[40px] shadow-xl border border-gray-100 space-y-8">
            <h3 className="text-[11px] font-black text-[#A0AEC0] uppercase tracking-widest">
              Configuração
            </h3>
              
              <div className="space-y-2">
                <label className="text-xs font-bold text-[#4A5568] ml-1">Tipo de Gutta</label>
                <select
                  value={gpType}
                  onChange={(e) => setGpType(e.target.value as GuttaPerchaType)}
                  className="w-full px-6 py-4 bg-[#F7FAFC] rounded-2xl border-2 border-transparent focus:border-[#ED8936] outline-none font-bold transition-all appearance-none text-[#2D3748]"
                >
                  {GUTTA_PERCHA_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-[#4A5568] ml-1">Funcionário</label>
                <select
                  value={employeeId}
                  onChange={(e) => setEmployeeId(e.target.value)}
                  className="w-full px-6 py-4 bg-[#F7FAFC] rounded-2xl border-2 border-transparent focus:border-[#ED8936] outline-none font-bold transition-all appearance-none text-[#2D3748]"
                  required
                >
                  <option value="">Selecione...</option>
                  {employees.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
                </select>
              </div>

              <div className="space-y-4 p-8 bg-blue-50/30 rounded-[32px] border-2 border-blue-100/50 shadow-inner">
                <label className="text-[11px] font-black text-[#3182CE] uppercase tracking-widest px-1 flex items-center gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-[#3182CE]" />
                  Retirar de Trifilada (KG)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={inputWeight}
                  onChange={(e) => setInputWeight(e.target.value)}
                  placeholder="0,000"
                  className="w-full px-6 py-4 bg-white text-[#2D3748] rounded-2xl border-2 border-transparent focus:border-[#3182CE] outline-none font-black text-3xl transition-all shadow-sm"
                  required
                />
                <div className="flex flex-col gap-1 px-1">
                  <p className="text-[10px] font-bold text-[#718096]">
                    Saldo Atual: <span className="font-black text-[#2D3748]">{formatWeight(balances[gpType] || 0)}</span>
                  </p>
                  <p className={cn(
                    "text-[10px] font-black uppercase tracking-tighter",
                    (balances[gpType] || 0) - (parseFloat(inputWeight.replace(',', '.')) || 0) < 0 ? "text-red-500" : "text-[#3182CE]"
                  )}>
                    Saldo Após: {formatWeight((balances[gpType] || 0) - (parseFloat(inputWeight.replace(',', '.')) || 0))}
                  </p>
                </div>
              </div>
            </div>

            {/* Calculations Summary */}
            <div className="bg-[#2D3748] p-8 rounded-[40px] shadow-xl text-white space-y-6">
            <h3 className="text-[11px] font-black text-[#718096] uppercase tracking-widest">
              Resumo do Processo
            </h3>
              <div className="space-y-4">
                <div className="flex justify-between items-end border-b border-white/10 pb-4">
                  <span className="text-xs font-bold text-[#A0AEC0]">Entrada Total</span>
                  <span className="font-mono font-black text-lg">{formatWeight(totalInput)}</span>
                </div>
                <div className="flex justify-between items-end border-b border-white/10 pb-4">
                  <span className="text-xs font-bold text-[#A0AEC0]">Produção Líquida</span>
                  <span className="font-mono font-black text-lg text-green-400">{formatWeight(totalProduction)}</span>
                </div>
                <div className="flex justify-between items-end pt-2">
                  <span className="text-sm font-black uppercase text-[#ED8936]">Sobra (REFUGO)</span>
                  <span className="font-mono font-black text-2xl text-[#ED8936]">{formatWeight(refugoWeight)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Tips List */}
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white p-10 rounded-[40px] shadow-xl border border-gray-100 min-h-[400px] flex flex-col">
              <div className="flex items-center justify-between mb-10">
                <h3 className="text-xl font-extrabold text-[#2D3748]">
                  Pontas Cortadas
                </h3>
                <button
                  type="button"
                  onClick={addProductionItem}
                  className="px-6 py-3 bg-[#ED8936]/10 text-[#ED8936] hover:bg-[#ED8936] hover:text-white rounded-xl font-bold transition-all active:scale-95"
                >
                  Adicionar Ponta
                </button>
              </div>

              <div className="space-y-4 flex-1">
                <AnimatePresence initial={false}>
                  {productionItems.map((item, index) => (
                    <motion.div
                      key={index}
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      className="flex gap-4 items-end bg-[#F7FAFC] p-6 rounded-3xl group"
                    >
                      <div className="flex-1 space-y-2">
                        <label className="text-[10px] font-black text-[#A0AEC0] uppercase tracking-widest px-1">Modelo de Ponta</label>
                        <select
                          value={item.tipId}
                          onChange={(e) => updateItem(index, 'tipId', e.target.value)}
                          className="w-full px-4 py-3 bg-white border-2 border-transparent focus:border-[#ED8936] rounded-xl outline-none font-bold text-sm transition-all"
                        >
                          <option value="">Selecione a ponta...</option>
                          {filteredTips.map(t => (
                            <option key={t.id} value={t.id}>{t.productName} - {t.name}</option>
                          ))}
                        </select>
                      </div>
                      <div className="w-32 space-y-2">
                        <label className="text-[10px] font-black text-[#A0AEC0] uppercase tracking-widest px-1">Peso (KG)</label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={item.weight}
                          onChange={(e) => updateItem(index, 'weight', e.target.value)}
                          placeholder="0,000"
                          className="w-full px-4 py-3 bg-white border-2 border-transparent focus:border-[#ED8936] rounded-xl outline-none font-black text-right transition-all"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => removeItem(index)}
                        className="p-3 bg-white text-red-500 rounded-xl hover:bg-red-500 hover:text-white transition-all shadow-sm"
                      >
                        <Trash2 className="w-5 h-5" />
                      </button>
                    </motion.div>
                  ))}
                </AnimatePresence>

                {productionItems.length === 0 && (
                  <div className="flex flex-col items-center justify-center p-20 text-[#A0AEC0] border-2 border-dashed border-[#EDF2F7] rounded-[32px]">
                    <p className="font-bold">Nenhuma ponta adicionada ao corte.</p>
                  </div>
                )}
              </div>

              {error && (
                <div className="mt-8 p-4 bg-red-50 text-red-600 rounded-2xl text-sm font-bold flex items-center gap-3">
                  <AlertCircle className="w-5 h-5" /> {error}
                </div>
              )}

              <div className="mt-12 flex gap-4">
                <button
                  type="submit"
                  disabled={loading}
                  className={cn(
                    "flex-1 py-5 text-white rounded-2xl font-black text-xl shadow-xl transition-all flex items-center justify-center gap-3 active:scale-[0.98] disabled:bg-[#CBD5E0]",
                    editingId ? "bg-blue-600 hover:bg-blue-700 shadow-blue-200" : "bg-[#ED8936] hover:bg-[#DD6B20] shadow-orange-200"
                  )}
                >
                  {loading ? "Processando..." : editingId ? "Atualizar Corte" : "Finalizar Corte"}
                </button>
              </div>
            </div>
          </div>
        </div>
      </form>

      {/* History Section */}
      <div className="space-y-6 pt-12 border-t border-[#EDF2F7]">
        <div className="flex items-center justify-between px-2">
          <div className="flex items-center gap-3">
            <History className="w-5 h-5 text-[#ED8936]" />
            <h2 className="text-xl font-extrabold text-[#2D3748]">Histórico de Corte</h2>
          </div>
          <span className="text-[10px] font-black text-[#A0AEC0] uppercase tracking-widest px-3 py-1.5 bg-[#F7FAFC] rounded-full">
            Últimos 20 cortes
          </span>
        </div>

        {historyLoading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-[#ED8936]" />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            <AnimatePresence mode="popLayout">
              {history.map((tx) => (
                <motion.div
                  key={tx.id}
                  layout
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm hover:shadow-md transition-all group relative overflow-hidden"
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                      <div className="grid grid-cols-2 md:grid-cols-6 gap-6 flex-1">
                        <div className="space-y-1">
                          <span className="text-[9px] font-black text-[#A0AEC0] uppercase tracking-widest block">Data</span>
                          <div className="flex items-center gap-2 font-bold text-[#2D3748] text-sm">
                            <Calendar className="w-3 h-3 text-[#ED8936]" />
                            {tx.date}
                          </div>
                        </div>
                        <div className="space-y-1">
                          <span className="text-[9px] font-black text-[#A0AEC0] uppercase tracking-widest block">Lote</span>
                          <div className="flex items-center gap-2 font-bold text-[#2D3748] text-sm">
                            <Hash className="w-3 h-3 text-[#ED8936]" />
                            {tx.lotNumber || '-'}
                          </div>
                        </div>
                        <div className="space-y-1">
                          <span className="text-[9px] font-black text-[#A0AEC0] uppercase tracking-widest block">Retirado</span>
                          <div className="font-bold text-[#3182CE] text-xs">
                            {formatWeight(tx.inputWeight || 0)}
                          </div>
                        </div>
                        <div className="space-y-1">
                          <span className="text-[9px] font-black text-[#A0AEC0] uppercase tracking-widest block">Produzido</span>
                          <div className="font-black text-green-500 text-sm">
                            {formatWeight(tx.outputWeight || 0)}
                          </div>
                        </div>
                        <div className="space-y-1">
                          <span className="text-[9px] font-black text-[#A0AEC0] uppercase tracking-widest block">Refugo</span>
                          <div className="font-black text-red-500 text-xs">
                            {formatWeight(tx.refugoWeight || 0)}
                          </div>
                        </div>
                        <div className="space-y-1">
                          <span className="text-[9px] font-black text-[#A0AEC0] uppercase tracking-widest block">Pontas</span>
                          <div className="font-black text-[#2D3748] text-sm">
                            {tx.items?.length || 0} mod
                          </div>
                        </div>
                      </div>
                    
                    <div className="flex items-center gap-2">
                       <button
                         onClick={() => handleEdit(tx)}
                         disabled={!!deletingId}
                         className="p-3 bg-blue-50 text-blue-500 rounded-xl hover:bg-blue-500 hover:text-white transition-all active:scale-90 shadow-sm disabled:opacity-50"
                         title="Editar corte"
                       >
                         <Pencil className="w-4 h-4" />
                       </button>
                       <button
                         onClick={() => tx.id && handleDelete(tx.id)}
                         disabled={!!deletingId}
                         className={cn(
                           "p-3 rounded-xl transition-all active:scale-90 shadow-sm flex items-center gap-2 disabled:opacity-50",
                           confirmDeleteId === tx.id 
                             ? "bg-orange-500 text-white w-auto px-4" 
                             : "bg-red-50 text-red-500 hover:bg-red-500 hover:text-white"
                         )}
                         title={confirmDeleteId === tx.id ? "Confirmar exclusão" : "Excluir corte"}
                       >
                         {deletingId === tx.id ? (
                           <Loader2 className="w-4 h-4 animate-spin" />
                         ) : confirmDeleteId === tx.id ? (
                           <>
                             <Trash2 className="w-3 h-3" />
                             <span className="text-[10px] font-black uppercase tracking-widest leading-none">Confirmar?</span>
                           </>
                         ) : (
                           <Trash2 className="w-4 h-4" />
                         )}
                       </button>
                    </div>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
            {history.length === 0 && (
              <div className="p-12 border-2 border-dashed border-[#EDF2F7] rounded-[32px] text-center text-[#A0AEC0] font-medium">
                Nenhum histórico de corte encontrado.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
