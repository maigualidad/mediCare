import { redirect } from "next/navigation";

import { medicationTitle, patientFirstName } from "@/lib/display";
import { readRole } from "@/lib/role";
import { loadState } from "@/lib/service";
import {
  buildAlerts,
  buildHistoryView,
  buildNotificationFeed,
  buildSimulatorDoses,
  buildStockView,
  buildTodayView,
} from "@/lib/views";

import { AlertsPanel } from "@/components/caregiver/AlertsPanel";
import { HistoryView } from "@/components/caregiver/HistoryView";
import { TreatmentForm } from "@/components/caregiver/TreatmentForm";
import { SetupWizard } from "@/components/caregiver/SetupWizard";
import {
  MobileHeader,
  MobileNav,
  Sidebar,
  type CaregiverView,
} from "@/components/caregiver/Sidebar";
import { StockView } from "@/components/caregiver/StockView";
import { TodayView } from "@/components/caregiver/TodayView";

// El panel refleja el estado real de la planilla en cada carga.
export const dynamic = "force-dynamic";

const VIEWS: CaregiverView[] = [
  "hoy",
  "configuracion",
  "tratamientos",
  "stock",
  "historial",
];

function parseView(value: string | undefined): CaregiverView {
  return VIEWS.includes(value as CaregiverView)
    ? (value as CaregiverView)
    : "hoy";
}

export default async function CaregiverPage({
  searchParams,
}: {
  searchParams: Promise<{ vista?: string; id?: string }>;
}) {
  const { vista, id } = await searchParams;
  const view = parseView(vista);

  // El panel es del cuidador. La paciente nunca tiene que llegar acá: su
  // dispositivo abre siempre en su pantalla (RF-3.1, RNF-3.2).
  const role = await readRole();
  if (role === "patient") redirect("/paciente");

  if (role === null) redirect("/bienvenida");

  const state = await loadState();
  const alerts = buildAlerts(state);
  const today = buildTodayView(state);
  const patientName = patientFirstName(state.profile);

  // Con `id` el formulario edita en lugar de crear (RF-2.7).
  const editing = id
    ? state.medications.find((med) => med.id === id)
    : undefined;
  const editingDoses = editing
    ? state.doses.filter((dose) => dose.medicationId === editing.id)
    : [];

  return (
    // En teléfono el shell va a pantalla completa: el marco redondeado y el
    // fondo lavanda alrededor sólo tienen sentido cuando sobra ancho.
    <div className="page-gradient min-h-screen md:px-[28px] md:pb-[48px] md:pt-[32px]">
      <div className="mx-auto flex max-w-[1400px] flex-col overflow-hidden bg-white md:flex-row md:rounded-6xl md:shadow-shell">
        <Sidebar
          active={view}
          profile={state.profile}
          medicationCount={state.medications.length}
        />
        <MobileHeader
          active={view}
          profile={state.profile}
          medicationCount={state.medications.length}
        />

        <main className="relative min-w-0 flex-1 bg-white">
          {/* El padding inferior deja lugar a la barra de navegación fija. */}
          <div className="flex flex-col gap-[22px] px-[20px] pb-[calc(84px+env(safe-area-inset-bottom))] pt-[22px] md:gap-[26px] md:px-[38px] md:pb-[44px] md:pt-[34px]">
            {/* La configuración inicial arma su propio encabezado: el
                "Paso N de 3" depende de un estado que vive en el cliente. */}
            {view === "configuracion" ? null : (
              <Header
                view={view}
                dateLabel={today.dateLabel}
                patientName={patientName}
                patientFullName={state.profile.patientName}
                editingName={editing ? medicationTitle(editing) : null}
                alerts={alerts}
                lowStockCount={buildStockView(state).filter((i) => i.low).length}
              />
            )}

            {view === "hoy" ? (
              <TodayView
                view={today}
                alerts={alerts}
                patientName={patientName}
                simulatorDoses={buildSimulatorDoses(state)}
                notifications={buildNotificationFeed(state)}
              />
            ) : null}

            {view === "configuracion" ? (
              <SetupWizard profile={state.profile} />
            ) : null}

            {view === "tratamientos" ? (
              <TreatmentForm
                today={state.today}
                patientName={patientName}
                medication={editing}
                doseCount={editingDoses.length}
                confirmedCount={
                  editingDoses.filter(
                    (dose) => dose.status === "taken" || dose.status === "late",
                  ).length
                }
              />
            ) : null}

            {view === "stock" ? (
              <StockView items={buildStockView(state)} />
            ) : null}

            {view === "historial" ? (
              <HistoryView view={buildHistoryView(state)} />
            ) : null}
          </div>
        </main>
      </div>

      <MobileNav active={view} />
    </div>
  );
}

function Header({
  view,
  dateLabel,
  patientName,
  patientFullName,
  editingName,
  alerts,
  lowStockCount,
}: {
  view: CaregiverView;
  dateLabel: string;
  patientName: string;
  patientFullName: string;
  editingName: string | null;
  alerts: ReturnType<typeof buildAlerts>;
  lowStockCount: number;
}) {
  const copy: Record<CaregiverView, { eyebrow: string; title: string }> = {
    hoy: { eyebrow: dateLabel, title: `Hoy, el día de ${patientName}` },
    configuracion: { eyebrow: "", title: "Configuración inicial" },
    tratamientos: editingName
      ? { eyebrow: editingName, title: "Editar medicamento" }
      : {
          eyebrow: `Tratamientos de ${patientName}`,
          title: "Agregar un medicamento",
        },
    stock: { eyebrow: patientFullName, title: "Stock disponible" },
    historial: {
      eyebrow: `${patientFullName} · últimos 30 días`,
      title: "Historial",
    },
  };

  return (
    <header className="flex flex-wrap items-start justify-between gap-[16px] md:gap-[24px]">
      <div className="min-w-0">
        <div className="text-[13px] font-medium tracking-[.03em] text-ink-muted">
          {copy[view].eyebrow}
        </div>
        <h1 className="m-0 mt-[6px] text-[26px] font-bold leading-[1.15] tracking-[-.02em] text-ink md:text-[34px]">
          {copy[view].title}
        </h1>
      </div>

      <div className="flex flex-wrap items-center gap-[10px] md:gap-[12px]">
        {view === "stock" && lowStockCount > 0 ? (
          <div className="max-w-[340px] rounded-md bg-danger-bg px-[18px] py-[14px] text-[13.5px] font-semibold text-danger">
            {lowStockCount === 1
              ? "1 medicamento con menos de 5 días de stock."
              : `${lowStockCount} medicamentos con menos de 5 días de stock.`}
          </div>
        ) : null}

        {view === "hoy" || view === "historial" ? <ExportPdfButton /> : null}

        {view !== "tratamientos" ? (
          <AlertsPanel alerts={alerts} />
        ) : null}
      </div>
    </header>
  );
}

/**
 * RF-8.1 pide el PDF para llevar a la consulta médica. Queda fuera del
 * alcance de esta demo: el botón está a la vista pero desactivado, en lugar de
 * simular una exportación que no existe.
 */
function ExportPdfButton() {
  return (
    <button
      type="button"
      disabled
      title="La exportación a PDF no está incluida en la demo"
      className="flex items-center gap-[8px] rounded-sm border border-line-strong bg-white px-[16px] py-[11px] text-[13.5px] font-medium text-ink-3 opacity-45"
    >
      Exportar PDF
    </button>
  );
}
