import { useEffect, useState } from 'react';
import React from 'react';
import { collection, query, orderBy, onSnapshot, addDoc, updateDoc, doc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { Employee } from '../types';
import { Plus, UserPlus, Trash2, Edit2, CheckCircle2, XCircle, Loader2, Users } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';

export default function EmployeesManagement() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);

  useEffect(() => {
    const q = query(collection(db, 'employees'), orderBy('name', 'asc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Employee));
      setEmployees(docs);
      setLoading(false);
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, 'employees');
    });
    return () => unsubscribe();
  }, []);

  const handleDelete = async (id: string) => {
    if (!confirm("Tem certeza que deseja excluir este funcionário?")) return;
    try {
      await deleteDoc(doc(db, 'employees', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `employees/${id}`);
    }
  };

  const toggleStatus = async (emp: Employee) => {
    try {
      await updateDoc(doc(db, 'employees', emp.id!), {
        active: !emp.active,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `employees/${emp.id}`);
    }
  };

  return (
    <div className="space-y-12">
      <header className="flex items-center justify-between">
        <div className="space-y-2">
          <h1 className="text-4xl font-extrabold text-[#2D3748] tracking-tight text-balance">Gestão de Funcionários</h1>
          <p className="text-[#718096] font-medium">Cadastre e gerencie os colaboradores responsáveis pelas operações.</p>
        </div>
        <button
          onClick={() => {
            setEditingEmployee(null);
            setShowForm(true);
          }}
          className="bg-[#ED8936] hover:bg-[#DD6B20] text-white px-8 py-4 rounded-2xl font-black shadow-lg shadow-orange-200 transition-all active:scale-[0.98]"
        >
          Novo Funcionário
        </button>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-8">
        {employees.map((emp) => (
          <motion.div
            layout
            key={emp.id}
            className={cn(
              "bg-white p-8 rounded-[40px] border border-[#E2E8F0] shadow-xl hover:shadow-2xl transition-all group relative overflow-hidden",
              !emp.active && "opacity-75 grayscale-[0.5]"
            )}
          >
            <div className="flex items-start justify-between mb-6">
              <div className="bg-[#F7FAFC] p-4 rounded-2xl">
                {/* Employee Icon Removed */}
              </div>
              <div className="flex gap-2">
                <button 
                  onClick={() => {
                    setEditingEmployee(emp);
                    setShowForm(true);
                  }}
                  className="px-3 py-2 rounded-xl hover:bg-blue-50 text-blue-500 transition-colors text-xs font-bold"
                >
                  Editar
                </button>
                <button 
                  onClick={() => handleDelete(emp.id!)}
                  className="px-3 py-2 rounded-xl hover:bg-red-50 text-red-500 transition-colors text-xs font-bold"
                >
                  Excluir
                </button>
              </div>
            </div>

            <div className="space-y-4">
              <h3 className="text-2xl font-black text-[#2D3748] tracking-tight">{emp.name}</h3>
              <button 
                onClick={() => toggleStatus(emp)}
                className={cn(
                  "px-4 py-1.5 text-[10px] font-black uppercase tracking-widest rounded-full flex items-center justify-center transition-all",
                  emp.active ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"
                )}
              >
                {emp.active ? 'Ativo' : 'Inativo'}
              </button>
            </div>
          </motion.div>
        ))}
        {employees.length === 0 && !loading && (
          <div className="col-span-full py-20 bg-white rounded-[40px] border-2 border-dashed border-[#E2E8F0] flex flex-col items-center justify-center text-center">
            <p className="text-[#718096] font-bold">Nenhum funcionário cadastrado.</p>
          </div>
        )}
      </div>

      <AnimatePresence>
        {showForm && (
          <EmployeeFormModal 
            onClose={() => setShowForm(false)} 
            editingEmployee={editingEmployee}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function EmployeeFormModal({ onClose, editingEmployee }: { onClose: () => void, editingEmployee: Employee | null }) {
  const [name, setName] = useState(editingEmployee?.name || '');
  const [active, setActive] = useState(editingEmployee?.active ?? true);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const data = {
      name,
      active,
      createdAt: editingEmployee?.createdAt || serverTimestamp()
    };

    try {
      if (editingEmployee) {
        await updateDoc(doc(db, 'employees', editingEmployee.id!), data);
      } else {
        await addDoc(collection(db, 'employees'), data);
      }
      onClose();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'employees');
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
        className="bg-white w-full max-w-md rounded-[40px] shadow-2xl p-10 space-y-8"
      >
        <h2 className="text-3xl font-black text-[#2D3748] tracking-tight">
          {editingEmployee ? 'Editar Funcionário' : 'Novo Funcionário'}
        </h2>

        <form onSubmit={handleSubmit} className="space-y-8">
          <div className="space-y-2">
            <label className="text-[11px] font-black text-[#A0AEC0] uppercase tracking-widest px-1">Nome Completo</label>
            <input
              autoFocus
              className="w-full px-6 py-4 bg-[#F7FAFC] rounded-2xl outline-none font-bold text-[#2D3748] border-2 border-transparent focus:border-[#ED8936] transition-all"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="Ex: João da Silva"
              required
            />
          </div>

          <div className="space-y-4">
            <label className="text-[11px] font-black text-[#A0AEC0] uppercase tracking-widest px-1">Status na Empresa</label>
            <div className="flex gap-4">
              {[true, false].map(s => (
                <button
                  key={s.toString()}
                  type="button"
                  onClick={() => setActive(s)}
                  className={cn(
                    "flex-1 py-4 rounded-2xl font-bold transition-all border-2",
                    active === s 
                      ? "bg-[#2D3748] text-white border-[#2D3748] shadow-lg" 
                      : "bg-[#F7FAFC] text-[#718096] border-transparent hover:border-[#ED8936]/30"
                  )}
                >
                  {s ? 'Ativo' : 'Inativo'}
                </button>
              ))}
            </div>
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
              className="flex-1 py-5 bg-[#ED8936] hover:bg-[#DD6B20] text-white rounded-2xl font-black shadow-lg shadow-orange-200 transition-all flex items-center justify-center gap-3 disabled:bg-[#CBD5E0]"
            >
              {loading ? "Processando..." : 'Salvar Dados'}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
