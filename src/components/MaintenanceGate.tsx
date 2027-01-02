import React from 'react';
import { Clock, ShieldAlert, Wrench } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import type { MaintenanceModuleKey } from '../types';

interface MaintenanceGateProps {
  moduleKey: MaintenanceModuleKey;
  children: React.ReactNode;
}

export const MaintenanceGate: React.FC<MaintenanceGateProps> = ({ moduleKey, children }) => {
  const { maintenanceConfig, isAdmin, t } = useAuth();
  const isSiteDown = Boolean(maintenanceConfig.modules?.site);
  const isModuleDown = Boolean(maintenanceConfig.modules?.[moduleKey]);

  if (!isSiteDown && !isModuleDown) {
    return <>{children}</>;
  }

  // Admins always bypass maintenance so they can fix and turn it back on safely
  if (isAdmin) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-100">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0" />
            <span>
              Admin Preview: <strong>{isSiteDown ? 'ENTIRE SITE' : moduleKey.toUpperCase()}</strong> is currently in Maintenance Mode for regular users.
            </span>
          </div>
          {maintenanceConfig.eta && (
            <span className="text-amber-200/90">ETA: {maintenanceConfig.eta}</span>
          )}
        </div>
        {children}
      </div>
    );
  }

  return (
    <div className="mx-auto my-12 max-w-lg rounded-2xl border border-amber-500/35 bg-[#12101a] p-8 text-center shadow-2xl">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-amber-500/35 bg-amber-500/10 text-amber-300">
        <Wrench className="w-6 h-6" />
      </div>
      <h2 className="mt-4 text-xl font-bold text-white">{t('maint.title')}</h2>
      <p className="mt-2 text-sm text-zinc-300 leading-relaxed">
        {maintenanceConfig.message || 'This section is temporarily paused for scheduled upgrades.'}
      </p>
      {maintenanceConfig.eta && (
        <div className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-amber-200">
          <Clock className="w-3.5 h-3.5" />
          <span>Estimated Return: {maintenanceConfig.eta}</span>
        </div>
      )}
      <p className="mt-4 text-[11px] text-zinc-400">{t('maint.note')}</p>
    </div>
  );
};
