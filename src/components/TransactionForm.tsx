import { useState, useEffect } from 'react';
import React from 'react';
import { collection, addDoc, serverTimestamp, query, where, getDocs, orderBy, limit, deleteDoc, doc, onSnapshot } from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from '../lib/firebase';
import { GUTTA_PERCHA_TYPES, MOVEMENT_TYPES, MovementType, GuttaPerchaType, Transaction } from '../types';
import { Package, Hash, Save, AlertTriangle, Loader2, CheckCircle, Trash2, History, Calendar, User as UserIcon, Pencil } from 'lucide-react';
import { cn, formatWeight } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';

export default function TransactionForm({ onComplete, fixedMoveType }: { onComplete: () => void, fixedMoveType?: MovementType }) {
  const [lotNumber, setLotNumber] = useState<string>('');
  const [availableLots, setAvailableLots] = useState<string[]>([]);
  const [date, setDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [gpType, setGpType] = useState<GuttaPerchaType>('Gutta Percha Normal');
  const [moveType, setMoveType] = useState<MovementType>(fixedMoveType || 'Entrada');
  const [weight, setWeight] = useState<string>('');
  const [weightTaken, setWeightTaken] = useState<string>('');
  const [scrapWeight, setScrapWeight] = useState<string>('0');
  const [employeeId, setEmployeeId] = useState<string>('');
  const [employees, setEmployees] = useState<{ id: string, name: string }[]>([]);
  const [balances, setBalances] = useState<Record<string, number>>({});
  const [history, setHistory] = useState<Transaction[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [notes, setNotes] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setHistoryLoading(true);
    // 监听历史记录
    const qHistory = query(
      collection(db, 'transactions'),
      where('movementType', '==', fixedMoveType || moveType),
      limit(200)
    );

    const unsubscribeHistory = onSnapshot(qHistory, (snapshot) => {
      console.log("History snapshot for", fixedMoveType || moveType, gpType, ":", snapshot.size, "docs");
      const docs = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Transaction));
      // Sort by createdAt desc or date/time desc client-side to avoid index requirement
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

    // 监听员工
    const unsubscribeEmployees = onSnapshot(collection(db, 'employees'), (snap) => {
      setEmployees(snap.docs.map(doc => ({ id: doc.id, name: doc.data().name })));
    });

    // 监听余额和批次 (实时)
    const unsubscribeBalances = onSnapshot(collection(db, 'transactions'), (snapshot) => {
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
            case 'Entrada': 
              newBalances[type] += data.weight; 
              break;
            case 'Saída': 
              newBalances[type] -= data.weight; 
              break;
            case 'Trifilação': 
              // Laminada balance logic in this form: 
              // This form usually shows the balance of the source material.
              // If it's Laminada form, it should subtract the total taken.
              newBalances[type] -= (data.inputWeight || data.weight); 
              break;
            case 'Corte': 
              // Corte doesn't affect Laminada balance, so we do nothing here if this is only showing Laminada.
              // But usually newBalances in this form is used for "Saldo Laminada" info text.
              break;
          }
        }
      });

      setAvailableLots(Array.from(lots).sort());
      setBalances(newBalances);
    });

    return () => {
      unsubscribeHistory();
      unsubscribeEmployees();
      unsubscribeBalances();
    };
  }, [gpType, moveType, fixedMoveType]);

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
      setError("Erro ao excluir lançamento: " + (err.message || "Permissão negada"));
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
    setMoveType(tx.movementType as MovementType);
    setWeight(tx.weight.toString().replace('.', ','));
    setWeightTaken(tx.inputWeight ? tx.inputWeight.toString().replace('.', ',') : '');
    setEmployeeId(tx.employeeId || '');
    setNotes(tx.notes || '');
    
    // Scroll to form
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Auto-calculate scrap weight
  useEffect(() => {
    if (fixedMoveType === 'Trifilação') {
      const taken = parseFloat(weightTaken.replace(',', '.'));
      const produced = parseFloat(weight.replace(',', '.'));
      
      // Auto-set weightTaken if it's currently empty or was just matching weight
      if (isNaN(taken) && !isNaN(produced)) {
         // Optionally we could auto-fill it, but for now we just use it for calculations 
         // if the user hasn't explicitly entered a different value
      }

      if (!isNaN(taken) && !isNaN(produced)) {
        const diff = taken - produced;
        setScrapWeight(Math.max(0, diff).toFixed(3).replace('.', ','));
      }
    }
  }, [weightTaken, weight, fixedMoveType]);

  const currentBalance = balances[gpType] || 0;
  const weightTakenNum = parseFloat(weightTaken.replace(',', '.'));
  const forecastedBalance = !isNaN(weightTakenNum) ? currentBalance - weightTakenNum : currentBalance;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser) return;
    
    setLoading(true);
    setError(null);

    const weightNum = parseFloat(weight.replace(',', '.'));
    const weightTakenNum = parseFloat(weightTaken.replace(',', '.'));
    const scrapNum = parseFloat(scrapWeight.replace(',', '.'));

    if (fixedMoveType === 'Trifilação') {
      if (isNaN(weightTakenNum) || weightTakenNum <= 0) {
        setError("Peso retirado da Laminada deve ser informado.");
        setLoading(false);
        return;
      }
      if (!employeeId) {
        setError("Por favor, selecione um funcionário.");
        setLoading(false);
        return;
      }
    }

    if (isNaN(weightNum) || weightNum <= 0) {
      setError("Peso produzido deve ser um número positivo.");
      setLoading(false);
      return;
    }

    const path = 'transactions';
    try {
      // If editing, we delete the old record first to ensure balances/logic remain clean
      if (editingId) {
        await deleteDoc(doc(db, path, editingId));
      }

      if (fixedMoveType === 'Trifilação') {
        const commonData = {
          lotNumber,
          date,
          guttaPerchaType: gpType,
          employeeId,
          createdAt: serverTimestamp(),
          userId: auth.currentUser.uid
        };

        // Single record for Trifilação
        await addDoc(collection(db, path), {
          ...commonData,
          movementType: 'Trifilação',
          weight: weightNum,
          inputWeight: weightTakenNum,
          refugoWeight: scrapNum,
          notes,
        });
      } else {
        await addDoc(collection(db, path), {
          lotNumber,
          date,
          guttaPerchaType: gpType,
          employeeId, // Optional here but good to have if provided
          movementType: fixedMoveType || moveType,
          weight: weightNum,
          notes,
          createdAt: serverTimestamp(),
          userId: auth.currentUser.uid
        });
      }
      onComplete();
      // Reset form
      setEditingId(null);
      setLotNumber('');
      setWeight('');
      setWeightTaken('');
      setNotes('');
    } catch (err: any) {
      handleFirestoreError(err, OperationType.WRITE, path);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-4xl font-extrabold text-[#2D3748] tracking-tight">
          {editingId ? 'Editar Lançamento' : fixedMoveType ? `Lançar ${fixedMoveType}` : 'Novo Lançamento'}
        </h1>
        <p className="text-[#718096] font-medium leading-relaxed">
          {editingId 
            ? 'Altere os dados abaixo e salve para atualizar o registro.'
            : fixedMoveType 
              ? `Informe o tipo de Gutta Percha e o peso para processar a ${fixedMoveType.toLowerCase()}.`
              : 'Selecione o tipo de Gutta Percha e o movimento realizado.'}
        </p>
      </header>

      <form onSubmit={handleSubmit} className={cn(
        "bg-white p-12 rounded-[40px] shadow-2xl border-2 space-y-10 transition-all",
        editingId ? "border-[#ED8936]" : "border-gray-100"
      )}>
        {editingId && (
          <div className="flex items-center justify-between p-4 bg-orange-50 border border-orange-100 rounded-2xl mb-8">
            <div className="flex items-center gap-2 text-sm font-bold text-[#ED8936]">
              <AlertTriangle className="w-4 h-4" />
              Você está editando um registro existente.
            </div>
            <button 
              type="button" 
              onClick={() => {
                setEditingId(null);
                setWeight('');
                setLotNumber('');
                setNotes('');
              }}
              className="text-[10px] font-black uppercase tracking-widest text-[#718096] hover:text-[#2D3748]"
            >
              Cancelar Edição
            </button>
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="space-y-4">
            <label className="text-[11px] font-black text-[#A0AEC0] uppercase tracking-widest px-1">
              Número do Lote
            </label>
            {fixedMoveType === 'Trifilação' && availableLots.length > 0 ? (
              <div className="space-y-2">
                <select
                  value={availableLots.includes(lotNumber) ? lotNumber : ""}
                  onChange={(e) => setLotNumber(e.target.value)}
                  className="w-full px-6 py-4 bg-[#F7FAFC] border-2 border-transparent focus:border-[#ED8936] focus:bg-white rounded-2xl outline-none font-black text-2xl text-[#2D3748] transition-all appearance-none cursor-pointer"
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
                    className="w-full px-6 py-4 bg-[#F7FAFC] border-2 border-transparent focus:border-[#ED8936] focus:bg-white rounded-2xl outline-none font-bold text-lg text-[#2D3748] transition-all mt-2"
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
                className="w-full px-6 py-4 bg-[#F7FAFC] border-2 border-transparent focus:border-[#ED8936] focus:bg-white rounded-2xl outline-none font-black text-2xl text-[#2D3748] transition-all"
                required
              />
            )}
          </div>
          <div className="space-y-4">
            <label className="text-[11px] font-black text-[#A0AEC0] uppercase tracking-widest px-1">
              Data da Operação
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-6 py-4 bg-[#F7FAFC] border-2 border-transparent focus:border-[#ED8936] focus:bg-white rounded-2xl outline-none font-black text-2xl text-[#2D3748] transition-all"
              required
            />
          </div>
        </div>

        <div className="space-y-8">
          {/* Employee Selection */}
          <div className="space-y-4">
            <label className="text-[11px] font-black text-[#A0AEC0] uppercase tracking-widest px-1">
              Funcionário Responsável
            </label>
            <select
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              className="w-full px-6 py-4 bg-[#F7FAFC] border-2 border-transparent focus:border-[#ED8936] focus:bg-white rounded-2xl outline-none font-bold text-[#2D3748] transition-all appearance-none cursor-pointer"
              required={fixedMoveType === 'Trifilação'}
            >
              <option value="">Selecione o funcionário...</option>
              {employees.map(emp => (
                <option key={emp.id} value={emp.id}>{emp.name}</option>
              ))}
            </select>
          </div>

          {/* GP Type Selection */}
          <div className="space-y-4">
            <label className="text-[11px] font-black text-[#A0AEC0] uppercase tracking-widest px-1">
              Tipo de Gutta Percha
            </label>
            <div className="grid grid-cols-1 gap-3">
              {GUTTA_PERCHA_TYPES.map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setGpType(type)}
                  className={cn(
                    "px-6 py-4 rounded-2xl text-left font-bold transition-all border-2 active:scale-[0.99]",
                    gpType === type 
                      ? "bg-[#2D3748] text-white border-[#2D3748] shadow-lg shadow-gray-300" 
                      : "bg-[#F7FAFC] text-[#4A5568] border-transparent hover:border-[#ED8936]/30"
                  )}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Movement Type - Hidden if fixed or Trifilada */}
            {!fixedMoveType ? (
              <div className="space-y-4">
                <label className="text-[11px] font-black text-[#A0AEC0] uppercase tracking-widest px-1">
                  Movimentação
                </label>
                <select
                  value={moveType}
                  onChange={(e) => setMoveType(e.target.value as MovementType)}
                  className="w-full px-6 py-4 bg-[#F7FAFC] border-2 border-transparent focus:border-[#ED8936] focus:bg-white rounded-2xl outline-none font-bold text-[#2D3748] transition-all appearance-none cursor-pointer"
                >
                  {MOVEMENT_TYPES.filter(m => m !== 'Corte').map(m => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
            ) : fixedMoveType !== 'Trifilação' ? (
              <div className="space-y-4">
                <label className="text-[11px] font-black text-[#A0AEC0] uppercase tracking-widest px-1">
                  Tipo de Operação
                </label>
                <div className="w-full px-6 py-4 bg-[#ED8936]/5 border-2 border-[#ED8936]/20 rounded-2xl font-black text-[#ED8936]">
                  {fixedMoveType}
                </div>
              </div>
            ) : null}

            {/* Weight Inputs */}
            <div className={cn("space-y-6", fixedMoveType === 'Trifilação' ? "col-span-1 md:col-span-2" : "")}>
              
              {fixedMoveType === 'Trifilação' && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 p-8 bg-orange-50/30 rounded-[32px] border-2 border-orange-100/50 shadow-inner">
                  <div className="space-y-4">
                    <label className="text-[11px] font-black text-[#ED8936] uppercase tracking-widest px-1 flex items-center gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-[#ED8936]" />
                      1. Retirar de Laminada (kg)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={weightTaken}
                      onChange={(e) => setWeightTaken(e.target.value)}
                      onBlur={() => {
                        // Fallback: if taken is empty but weight was entered, assume 1:1 if not set
                        if (!weightTaken && weight) setWeightTaken(weight);
                      }}
                      placeholder="0,000"
                      className="w-full px-6 py-4 bg-white border-2 border-transparent focus:border-[#ED8936] rounded-2xl outline-none font-black text-2xl text-[#2D3748] transition-all shadow-sm"
                      required
                    />
                    <div className="flex flex-col gap-1 px-1">
                      <p className="text-[10px] font-bold text-[#718096]">
                        Saldo Atual: <span className="text-[#3182CE]">{formatWeight(currentBalance)}</span>
                      </p>
                      <p className={cn(
                        "text-[10px] font-black uppercase tracking-tighter",
                        forecastedBalance < 0 ? "text-red-500" : "text-[#ED8936]"
                      )}>
                        Saldo Após: {formatWeight(forecastedBalance)}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <label className="text-[11px] font-black text-[#48BB78] uppercase tracking-widest px-1 flex items-center gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-[#48BB78]" />
                      2. Peso Produzido (kg)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={weight}
                      onChange={(e) => setWeight(e.target.value)}
                      placeholder="0,000"
                      className="w-full px-6 py-4 bg-white border-2 border-transparent focus:border-[#48BB78] rounded-2xl outline-none font-black text-2xl text-[#2D3748] transition-all shadow-sm"
                      required
                    />
                    <p className="text-[10px] font-bold text-[#718096] px-1 italic">
                      Material que vira Trifilada
                    </p>
                  </div>

                  <div className="space-y-4">
                    <label className="text-[11px] font-black text-red-500 uppercase tracking-widest px-1 flex items-center gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-red-500" />
                      3. Perda / Refugo (kg)
                    </label>
                    <div className="relative group">
                      <input
                        type="text"
                        readOnly
                        value={scrapWeight}
                        className="w-full px-6 py-4 bg-red-50/50 text-red-600 rounded-2xl border-2 border-dashed border-red-200 outline-none font-black text-2xl transition-all cursor-not-allowed"
                      />
                      <div className="absolute inset-0 bg-red-50/20 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none rounded-2xl" />
                    </div>
                    <p className="text-[10px] font-bold text-red-400 px-1 italic">Calculado automaticamente</p>
                  </div>
                </div>
              )}

              {!fixedMoveType || fixedMoveType !== 'Trifilação' ? (
                <div className="space-y-4">
                  <label className="text-[11px] font-black text-[#A0AEC0] uppercase tracking-widest px-1">
                    {fixedMoveType === 'Trifilação' ? 'Peso Trifilado Produzido (kg)' : 'Peso (kg)'}
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={weight}
                    onChange={(e) => setWeight(e.target.value)}
                    placeholder="0,000"
                    className="w-full px-6 py-4 bg-[#F7FAFC] border-2 border-transparent focus:border-[#ED8936] focus:bg-white rounded-2xl outline-none font-black text-2xl text-[#2D3748] transition-all placeholder:text-[#CBD5E0]"
                    required
                  />
                </div>
              ) : null}
            </div>
          </div>

          {/* Notes */}
          <div className="space-y-4">
            <label className="text-[11px] font-black text-[#A0AEC0] uppercase tracking-widest flex items-center gap-2 px-1">
              Observações
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex: Lote 123, Refugo de trifilação..."
              className="w-full px-6 py-4 bg-[#F7FAFC] border-2 border-transparent focus:border-[#ED8936] focus:bg-white rounded-2xl outline-none font-medium text-[#2D3748] transition-all min-h-[120px]"
            />
          </div>
        </div>

        {error && (
          <div className="p-4 bg-red-50 border border-red-100 text-red-600 rounded-2xl text-sm font-bold">
            {error}
          </div>
        )}

        <button
          disabled={loading}
          type="submit"
          className="w-full py-5 bg-[#ED8936] hover:bg-[#DD6B20] disabled:bg-[#CBD5E0] text-white rounded-[24px] font-black text-xl shadow-xl shadow-orange-200 transition-all active:scale-[0.98] flex items-center justify-center gap-3"
        >
          {loading ? (
            "Processando..."
          ) : editingId ? (
            "Atualizar Registro"
          ) : (
            "Salvar Registro"
          )}
        </button>
      </form>

      {/* History Section */}
      <div className="space-y-6 pt-12 border-t border-[#EDF2F7]">
        <div className="flex items-center justify-between px-2">
          <div className="flex items-center gap-3">
            <History className="w-5 h-5 text-[#ED8936]" />
            <h2 className="text-xl font-extrabold text-[#2D3748]">Histórico Recente</h2>
          </div>
          <span className="text-[10px] font-black text-[#A0AEC0] uppercase tracking-widest px-3 py-1.5 bg-[#F7FAFC] rounded-full">
            Últimos 20 lançamentos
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
                          <div className="font-bold text-[#ED8936] text-xs">
                            {formatWeight(tx.inputWeight || 0)}
                          </div>
                        </div>
                        <div className="space-y-1">
                          <span className="text-[9px] font-black text-[#A0AEC0] uppercase tracking-widest block">Trifilado</span>
                          <div className="font-black text-[#48BB78] text-base">
                            {formatWeight(tx.weight)}
                          </div>
                        </div>
                        <div className="space-y-1">
                          <span className="text-[9px] font-black text-[#A0AEC0] uppercase tracking-widest block">Refugo</span>
                          <div className="font-black text-red-500 text-xs">
                            {formatWeight(tx.refugoWeight || 0)}
                          </div>
                        </div>
                        <div className="space-y-1">
                          <span className="text-[9px] font-black text-[#A0AEC0] uppercase tracking-widest block">Responsável</span>
                          <div className="font-bold text-[#4A5568] text-[10px] truncate" title={employees.find(e => e.id === tx.employeeId)?.name || 'Desconhecido'}>
                            {employees.find(e => e.id === tx.employeeId)?.name || 'Desconhecido'}
                          </div>
                        </div>
                      </div>
                    
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleEdit(tx)}
                        disabled={!!deletingId}
                        className="p-3 bg-blue-50 text-blue-500 rounded-xl hover:bg-blue-500 hover:text-white transition-all active:scale-90 shadow-sm disabled:opacity-50"
                        title="Editar lançamento"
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
                        title={confirmDeleteId === tx.id ? "Confirmar exclusão" : "Excluir lançamento"}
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
                Nenhum lançamento recente encontrado.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
