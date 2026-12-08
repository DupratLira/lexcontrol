import { useEffect, useMemo, useState } from 'react';
import { supabase } from './lib/supabaseClient';
import Header from './components/Header';
import SearchBar from './components/SearchBar';
import FilterBar from './components/FilterBar';
import StatsGrid from './components/StatsGrid';
import MateriaDistribution from './components/MateriaDistribution';
import ViewTabs from './components/ViewTabs';
import ExpedientesTable from './components/ExpedientesTable';
import ExpedienteDetail from './components/ExpedienteDetail';
import NewExpedienteModal from './components/NewExpedienteModal';
import CalendarioView from './components/CalendarioView';
import AudienciasView from './components/AudienciasView';
import EscritosView from './components/EscritosView';
import InstallPrompt from './components/InstallPrompt';
import Login, { NuevaContrasena } from './components/Login';
import AdminUsuarios from './components/AdminUsuarios';
import ReportesView from './components/ReportesView';
import InformesView from './components/InformesView';
import Privacidad from './components/Privacidad';
import { useAuth } from './hooks/useAuth';
import { useExpedientes } from './hooks/useExpedientes';
import { useRolActual } from './hooks/useRolActual';
import { useNotificacionesCliente } from './hooks/useNotificacionesCliente';
import { computeStats, isVencimientoUrgente, isCongelado } from './utils/stats';
import { downloadExpedientesZip } from './utils/export';
import type { Materia, QuickFilter, TabMode } from './types';

export default function App() {
  if (window.location.pathname === '/privacidad' || window.location.pathname === '/privacy') {
    return <Privacidad />;
  }

  return <Authenticated />;
}

function Authenticated() {
  const {
    session,
    loading: authLoading,
    signIn,
    signOut,
    email,
    userId,
    recovering,
    resetPassword,
    updatePassword,
  } = useAuth();

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-navy-800 text-cream/40 text-sm">
        Cargando...
      </div>
    );
  }

  if (recovering && session) {
    return <NuevaContrasena onSubmit={async (p) => (await updatePassword(p))?.message ?? null} />;
  }

  if (!session) {
    return (
      <Login
        onSignIn={async (e, p) => (await signIn(e, p))?.message ?? null}
        onResetPassword={async (e) => (await resetPassword(e))?.message ?? null}
      />
    );
  }

  return <Dashboard userEmail={email ?? ''} userId={userId} onLogout={signOut} />;
}

function Dashboard({
  userEmail,
  userId,
  onLogout,
}: {
  userEmail: string;
  userId: string | null;
  onLogout: () => void;
}) {
  const {
    expedientes, loading, error, addExpediente, updateExpediente,
    addActuacion, updateActuacion, eliminarActuacion, concluirExpediente, eliminarExpediente,
    addAmparo, updateAmparo, eliminarAmparo, addApelacion, updateApelacion, eliminarApelacion,
    addEscrito, updateEscrito, marcarEscrito, eliminarEscrito,
  } = useExpedientes(userEmail);
  const { isAdmin, rol } = useRolActual(userEmail);
  const esCliente = rol === 'cliente';
  const esStaff = rol === 'admin' || rol === 'abogado';
  const { marcarVisto, tieneActualizacion } = useNotificacionesCliente(userId, esCliente);

  const [search, setSearch] = useState('');
  const [materia, setMateria] = useState<Materia | 'todas'>('todas');
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('todas');
  const [tab, setTab] = useState<TabMode>('tabla');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showNewModal, setShowNewModal] = useState(false);
  const [showUsuarios, setShowUsuarios] = useState(false);
  const [showReportes, setShowReportes] = useState(false);
  const [showInformes, setShowInformes] = useState(false);

  const stats = useMemo(() => computeStats(expedientes), [expedientes]);

  // Avance de pago por expediente (solo administradores): pactado vs cobrado según la tabla honorarios
  const [pagos, setPagos] = useState<Record<string, { pactado: number; cobrado: number }>>({});
  useEffect(() => {
    if (!isAdmin) { setPagos({}); return; }
    let vivo = true;
    supabase.from('honorarios').select('expediente_id, monto, fecha_pago').then(({ data }) => {
      if (!vivo || !data) return;
      const m: Record<string, { pactado: number; cobrado: number }> = {};
      for (const h of data as { expediente_id: number | null; monto: number | string; fecha_pago: string | null }[]) {
        if (h.expediente_id == null) continue;
        const k = String(h.expediente_id);
        const o = (m[k] ||= { pactado: 0, cobrado: 0 });
        const monto = Number(h.monto) || 0;
        o.pactado += monto;
        if (h.fecha_pago) o.cobrado += monto;
      }
      setPagos(m);
    });
    return () => { vivo = false; };
  }, [isAdmin, showInformes]);

  const filtered = useMemo(() => {
    let list = expedientes.filter((e) => !e.concluido);

    if (materia !== 'todas') list = list.filter((e) => e.materia === materia);

    switch (quickFilter) {
      case 'amparos':
        list = list.filter((e) => e.amparos.length > 0);
        break;
      case 'apelaciones':
        list = list.filter((e) => e.apelaciones.length > 0);
        break;
      case 'escritos':
        list = list.filter((e) => e.escritoPendiente);
        break;
      case 'urgentes':
        list = list.filter(isVencimientoUrgente);
        break;
      case 'congelados':
        list = list.filter(isCongelado);
        break;
    }

    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (e) =>
          e.numero.toLowerCase().includes(q) ||
          e.actor.toLowerCase().includes(q) ||
          e.demandado.toLowerCase().includes(q) ||
          e.juzgado.toLowerCase().includes(q)
      );
    }

    return list;
  }, [expedientes, materia, quickFilter, search]);

  const selected = selectedId ? expedientes.find((e) => e.id === selectedId) ?? null : null;

  const seleccionar = (id: string | null) => {
    setSelectedId(id);
    if (id && esCliente) marcarVisto(id);
  };

  return (
    <div className="min-h-screen pb-16">
      <Header
        userEmail={userEmail}
        onConectar={() =>
          alert('Para sincronizar un vencimiento con Google Calendar, abre el expediente y usa el botón "Sincronizar con Google Calendar" en la sección de Fecha Límite.')
        }
        onExportZip={() => downloadExpedientesZip(expedientes)}
        onLogout={onLogout}
        isAdmin={isAdmin}
        onOpenUsuarios={() => setShowUsuarios(true)}
        onOpenReportes={() => setShowReportes(true)}
        esStaff={esStaff}
        onOpenInformes={() => setShowInformes(true)}
        mostrarZip={isAdmin || esCliente}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5">
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3">
            No se pudo conectar con la base de datos: {error}
          </div>
        )}

        {loading ? (
          <div className="text-center text-sm text-navy-900/40 py-16">Cargando expedientes...</div>
        ) : (
          <>
            <div className={selected ? 'hidden lg:block space-y-5' : 'space-y-5'}>
              <InstallPrompt />
              <SearchBar value={search} onChange={setSearch} />
              <FilterBar
                activeMateria={materia}
                onChangeMateria={setMateria}
                onNuevoExpediente={() => setShowNewModal(true)}
                soloLectura={esCliente}
              />
              <StatsGrid stats={stats} active={quickFilter} onSelect={setQuickFilter} />
              <MateriaDistribution stats={stats} />
            </div>

            <div className={`flex items-center justify-between flex-wrap gap-3 ${selected ? 'hidden lg:flex' : ''}`}>
              <ViewTabs active={tab} onChange={setTab} />
            </div>

            <div className="lg:flex lg:items-start lg:gap-5">
              <div className={`space-y-5 ${selected ? 'hidden lg:block lg:w-[420px] lg:shrink-0' : 'w-full'}`}>
                {tab === 'tabla' && (
                  <ExpedientesTable
                    expedientes={filtered}
                    onSelect={seleccionar}
                    selectedId={selectedId}
                    tieneActualizacion={esCliente ? tieneActualizacion : undefined}
                    angosto={!!selected}
                    pagos={isAdmin ? pagos : undefined}
                  />
                )}
                {tab === 'calendario' && <CalendarioView expedientes={filtered} onSelect={seleccionar} />}
                {tab === 'audiencias' && <AudienciasView expedientes={filtered} onSelect={seleccionar} />}
                {tab === 'escritos' && <EscritosView expedientes={filtered} onSelect={seleccionar} />}
              </div>

              <div className={`flex-1 min-w-0 ${selected ? '' : 'hidden'}`}>
                {selected ? (
                  <ExpedienteDetail
                    key={selected.id}
                    expediente={selected}
                    soloLectura={esCliente}
                    isAdmin={isAdmin}
                    onBack={() => setSelectedId(null)}
                    onUpdate={(patch) => updateExpediente(selected.id, patch).catch((e) => alert('Error al guardar: ' + e.message))}
                    onAddActuacion={(desc) => addActuacion(selected.id, desc)}
                    onUpdateActuacion={(actuacionId, desc) => updateActuacion(actuacionId, desc).catch((e) => alert('Error: ' + e.message))}
                    onEliminarActuacion={(actuacionId) => eliminarActuacion(actuacionId).catch((e) => alert('Error: ' + e.message))}
                    onAddAmparo={(datos) => addAmparo(selected.id, datos).catch((e) => alert('Error al guardar: ' + e.message))}
                    onUpdateAmparo={(amparoId, datos) => updateAmparo(amparoId, datos).catch((e) => alert('Error: ' + e.message))}
                    onEliminarAmparo={(amparoId) => eliminarAmparo(amparoId).catch((e) => alert('Error: ' + e.message))}
                    onAddApelacion={(datos) => addApelacion(selected.id, datos).catch((e) => alert('Error al guardar: ' + e.message))}
                    onUpdateApelacion={(apelacionId, datos) => updateApelacion(apelacionId, datos).catch((e) => alert('Error: ' + e.message))}
                    onEliminarApelacion={(apelacionId) => eliminarApelacion(apelacionId).catch((e) => alert('Error: ' + e.message))}
                    onAddEscrito={(datos) => addEscrito(selected.id, datos).catch((e) => alert('Error al guardar: ' + e.message))}
                    onUpdateEscrito={(escritoId, datos) => updateEscrito(escritoId, datos).catch((e) => alert('Error: ' + e.message))}
                    onMarcarEscrito={(escritoId, completado) => marcarEscrito(escritoId, completado).catch((e) => alert('Error: ' + e.message))}
                    onEliminarEscrito={(escritoId) => eliminarEscrito(escritoId).catch((e) => alert('Error: ' + e.message))}
                    onConcluir={(datos) => {
                      concluirExpediente(selected.id, datos).catch((e) => alert('Error: ' + e.message));
                      setSelectedId(null);
                    }}
                    onEliminar={() => {
                      eliminarExpediente(selected.id).catch((e) => alert('Error: ' + e.message));
                      setSelectedId(null);
                    }}
                  />
                ) : (
                  <div className="hidden lg:flex items-center justify-center min-h-[400px] bg-white rounded-xl shadow-sm text-navy-900/30 text-sm text-center px-6">
                    Selecciona un expediente de la lista para ver su detalle aquí.
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </main>

      <footer className="text-center text-xs text-navy-900/40 py-6">
        Duprat Lira Abogados — Insurgentes Sur 300, Roma Norte, CDMX — Tel: 5551601668
      </footer>

      {showNewModal && (
        <NewExpedienteModal
          onClose={() => setShowNewModal(false)}
          onCreate={(data) => addExpediente(data).catch((e) => alert('Error al crear: ' + e.message))}
        />
      )}

      {showUsuarios && <AdminUsuarios onClose={() => setShowUsuarios(false)} />}

      {showReportes && <ReportesView expedientes={expedientes} onClose={() => setShowReportes(false)} />}

      {showInformes && esStaff && <InformesView userEmail={userEmail} onClose={() => setShowInformes(false)} />}
    </div>
  );
}
