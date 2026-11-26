import React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { User } from '../../types';
import { StatusBadge, LoadingSpinner } from '../../components/common';
import { ShieldCheck, UserX, UserCheck, ShieldAlert } from 'lucide-react';

export const EmployeesPage: React.FC = () => {
  const queryClient = useQueryClient();

  const { data: employees, isLoading } = useQuery({
    queryKey: ['admin-employees'],
    queryFn: async () => {
      const res: any = await api.get('/employees');
      return res.data as User[];
    },
  });

  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const res: any = await api.put(`/employees/${id}/status`, { status });
      return res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-employees'] });
    },
  });

  if (isLoading) return <LoadingSpinner text="Loading sales employees directory..." />;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold text-slate-900">Sales Access & Employee Management</h1>
        <p className="text-xs text-slate-500 mt-1">
          Synchronized from Application A (BrutallyHired). When an employee is marked Suspended or Exited, their sales
          access is revoked immediately while preserving historical transaction records.
        </p>
      </div>

      {/* Employees Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
            <tr>
              <th className="py-3 px-4">Employee ID & Name</th>
              <th className="py-3 px-4">Email</th>
              <th className="py-3 px-4">Role</th>
              <th className="py-3 px-4">Territory</th>
              <th className="py-3 px-4">Access Status</th>
              <th className="py-3 px-4 text-right">Access Control Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {employees?.map((emp) => (
              <tr key={emp.id} className="hover:bg-slate-50/50 transition-colors">
                <td className="py-3 px-4 font-bold text-slate-900">
                  <p>{emp.name}</p>
                  <span className="text-[10px] font-mono font-normal text-slate-400">
                    {emp.employeeId || 'ID-PENDING'}
                  </span>
                </td>

                <td className="py-3 px-4 text-slate-700">{emp.email}</td>

                <td className="py-3 px-4 font-semibold text-slate-800">
                  {emp.role.replace(/_/g, ' ')}
                </td>

                <td className="py-3 px-4 text-slate-600">{emp.territory || 'National'}</td>

                <td className="py-3 px-4">
                  <StatusBadge status={emp.status} />
                </td>

                <td className="py-3 px-4 text-right space-x-2">
                  {emp.status === 'ACTIVE' && (
                    <>
                      <button
                        onClick={() => statusMutation.mutate({ id: emp.id, status: 'SUSPENDED' })}
                        className="px-2.5 py-1 rounded border border-amber-300 bg-amber-50 text-amber-700 font-semibold text-[11px] hover:bg-amber-100 transition-colors"
                      >
                        Suspend
                      </button>
                      <button
                        onClick={() => statusMutation.mutate({ id: emp.id, status: 'EXITED' })}
                        className="px-2.5 py-1 rounded border border-rose-300 bg-rose-50 text-rose-700 font-semibold text-[11px] hover:bg-rose-100 transition-colors"
                      >
                        Revoke (Exited)
                      </button>
                    </>
                  )}

                  {emp.status !== 'ACTIVE' && (
                    <button
                      onClick={() => statusMutation.mutate({ id: emp.id, status: 'ACTIVE' })}
                      className="px-2.5 py-1 rounded border border-emerald-300 bg-emerald-50 text-emerald-700 font-semibold text-[11px] hover:bg-emerald-100 transition-colors"
                    >
                      Re-activate Access
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
