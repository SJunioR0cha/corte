import { useEffect, useState } from 'react';
import React from 'react';
import { collection, query, orderBy, onSnapshot, addDoc, updateDoc, doc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { GuttaTip, GUTTA_PERCHA_TYPES, GuttaPerchaType } from '../types';
import { formatWeight, cn } from '../lib/utils';
import { Plus, Settings2, Trash2, Edit2, CheckCircle2, XCircle, Info, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export default function TipsRegistration() {
  const [tips, setTips] = useState<GuttaTip[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingTip, setEditingTip] = useState<GuttaTip | null>(null);

  useEffect(() => {
    const q = query(collection(db, 'tips'), orderBy('name', 'asc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as GuttaTip));
      setTips(docs);
      setLoading(false);
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, 'tips');
    });
    return () => unsubscribe();
  }, []);

  const handleDelete = async (id: string) => {
    if (!confirm("Tem certeza que deseja excluir esta ponta?")) return;
    try {
      await deleteDoc(doc(db, 'tips', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `tips/${id}`);
    }
  };

  const toggleStatus = async (tip: GuttaTip) => {
    try {
      await updateDoc(doc(db, 'tips', tip.id!), {
        status: tip.status === 'Ativa' ? 'Inativa' : 'Ativa',
        updatedAt: serverTimestamp()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `tips/${tip.id}`);
    }
  };

  return (
    <div className="space-y-12">
      <header className="flex items-center justify-between">
        <div className="space-y-2">
          <h1 className="text-4xl font-extrabold text-[#2D3748] tracking-tight">Cadastro de Pontas</h1>
          <p className="text-[#718096] font-medium">Gerencie os modelos de pontas produzidos.</p>
        </div>
        <button
          onClick={() => {
            setEditingTip(null);
            setShowForm(true);
          }}
          className="bg-[#ED8936] hover:bg-[#DD6B20] text-white px-8 py-4 rounded-2xl font-black shadow-lg shadow-orange-200 transition-all active:scale-[0.98]"
        >
          Nova Ponta
        </button>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-8">
        {tips.map((tip) => (
          <motion.div
            layout
            key={tip.id}
            className={cn(
              "bg-white p-8 rounded-[40px] border border-[#E2E8F0] shadow-xl hover:shadow-2xl transition-all group relative overflow-hidden",
              tip.status === 'Inativa' && "opacity-75 grayscale-[0.5]"
            )}
          >
            <div className="flex items-start justify-between mb-6">
              <div className="bg-[#F7FAFC] p-4 rounded-2xl">
                {/* Product Icon Removed */}
              </div>
              <div className="flex gap-2">
                <button 
                  onClick={() => {
                    setEditingTip(tip);
                    setShowForm(true);
                  }}
                  className="px-3 py-2 rounded-xl hover:bg-blue-50 text-blue-500 transition-colors text-xs font-bold"
                >
                  Editar
                </button>
                <button 
                  onClick={() => handleDelete(tip.id!)}
                  className="px-3 py-2 rounded-xl hover:bg-red-50 text-red-500 transition-colors text-xs font-bold"
                >
                  Excluir
                </button>
              </div>
            </div>

            <div className="space-y-4">
              <h4 className="text-[10px] font-black text-[#ED8936] uppercase tracking-widest">{tip.productName}</h4>
              <h3 className="text-2xl font-black text-[#2D3748] tracking-tight line-clamp-1">{tip.name}</h3>
              <div className="flex flex-wrap gap-2">
                <span className="px-3 py-1 bg-[#F7FAFC] text-[#718096] text-[10px] font-black uppercase tracking-widest rounded-full">{tip.guttaPerchaType}</span>
              </div>
              
              <div className="pt-4 border-t border-[#EDF2F7] flex items-end justify-between">
                <div>
                  <p className="text-[10px] font-black text-[#A0AEC0] uppercase tracking-widest mb-1">Peso Padrão</p>
                  <p className="font-mono font-black text-xl text-[#2D3748] tracking-tighter">{formatWeight(tip.weight)}</p>
                </div>
                {tip.observations && (
                  <div className="relative group/obs">
                    <span className="text-[10px] font-black text-[#A0AEC0] uppercase cursor-help underline decoration-dotted">Obs</span>
                    <div className="absolute bottom-full right-0 mb-4 w-48 p-4 bg-[#2D3748] text-white text-xs rounded-2xl opacity-0 group-hover/obs:opacity-100 transition-opacity shadow-xl z-10 pointer-events-none font-medium leading-relaxed">
                      {tip.observations}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      <AnimatePresence>
        {showForm && (
          <TipFormModal 
            onClose={() => setShowForm(false)} 
            editingTip={editingTip}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function TipFormModal({ onClose, editingTip }: { onClose: () => void, editingTip: GuttaTip | null }) {
  const [productName, setProductName] = useState(editingTip?.productName || '');
  const [name, setName] = useState(editingTip?.name || '');
  const [gpType, setGpType] = useState<GuttaPerchaType>(editingTip?.guttaPerchaType || 'Gutta Percha Normal');
  const [weight, setWeight] = useState(editingTip?.weight.toString().replace('.', ',') || '');
  const [observations, setObservations] = useState(editingTip?.observations || '');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const weightNum = parseFloat(weight.replace(',', '.'));
    const data = {
      productName,
      name,
      guttaPerchaType: gpType,
      weight: weightNum,
      observations,
      updatedAt: serverTimestamp(),
      createdAt: editingTip?.createdAt || serverTimestamp()
    };

    try {
      const path = 'tips';
      if (editingTip) {
        await updateDoc(doc(db, path, editingTip.id!), data);
      } else {
        await addDoc(collection(db, path), data);
      }
      onClose();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'tips');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-[#2D3748]/40 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-white w-full max-w-xl rounded-[40px] shadow-2xl p-10 space-y-8"
      >
        <h2 className="text-3xl font-black text-[#2D3748] tracking-tight">
          {editingTip ? 'Editar Ponta' : 'Nova Ponta'}
        </h2>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-2">
            <label className="text-[11px] font-black text-[#A0AEC0] uppercase tracking-widest px-1">Nome do Produto</label>
            <input
              autoFocus
              className="w-full px-6 py-4 bg-[#F7FAFC] rounded-2xl outline-none font-bold text-[#2D3748] border-2 border-transparent focus:border-[#ED8936] transition-all"
              value={productName}
              onChange={e => setProductName(e.target.value)}
              placeholder="Ex: Cone de Gutta Percha"
              required
            />
          </div>

          <div className="space-y-2">
            <label className="text-[11px] font-black text-[#A0AEC0] uppercase tracking-widest px-1">Nome da Ponta</label>
            <input
              className="w-full px-6 py-4 bg-[#F7FAFC] rounded-2xl outline-none font-bold text-[#2D3748] border-2 border-transparent focus:border-[#ED8936] transition-all"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="Ex: #40 .04"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-[11px] font-black text-[#A0AEC0] uppercase tracking-widest px-1">Tipo GP</label>
              <select
                className="w-full px-6 py-4 bg-[#F7FAFC] rounded-2xl outline-none font-bold text-[#2D3748] border-2 border-transparent focus:border-[#ED8936] transition-all appearance-none"
                value={gpType}
                onChange={e => setGpType(e.target.value as GuttaPerchaType)}
              >
                {GUTTA_PERCHA_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-[11px] font-black text-[#A0AEC0] uppercase tracking-widest px-1">Peso (kg)</label>
              <input
                className="w-full px-6 py-4 bg-[#F7FAFC] rounded-2xl outline-none font-bold text-[#2D3748] border-2 border-transparent focus:border-[#ED8936] transition-all"
                value={weight}
                onChange={e => setWeight(e.target.value)}
                placeholder="0,000"
                required
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-[11px] font-black text-[#A0AEC0] uppercase tracking-widest px-1">Observações</label>
            <textarea
              className="w-full px-6 py-4 bg-[#F7FAFC] rounded-2xl outline-none font-medium text-[#2D3748] border-2 border-transparent focus:border-[#ED8936] transition-all min-h-[100px]"
              value={observations}
              onChange={e => setObservations(e.target.value)}
            />
          </div>

          <div className="flex gap-4 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-5 rounded-2xl font-bold text-[#718096] hover:bg-gray-100 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 py-5 bg-[#ED8936] hover:bg-[#DD6B20] text-white rounded-2xl font-black shadow-lg shadow-orange-200 transition-all flex items-center justify-center gap-3"
            >
              {loading ? "Processando..." : 'Salvar Alterações'}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
