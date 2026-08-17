import { PATIENT } from "@/lib/seed";
import { loadState } from "@/lib/service";
import {
  buildAlerts,
  buildHistoryView,
  buildStockView,
  buildTodayView,
} from "@/lib/views";

import { AlertsPanel } from "@/components/caregiver/AlertsPanel";
import { HistoryView } from "@/components/caregiver/HistoryView";
import { NewTreatmentForm } from "@/components/caregiver/NewTreatmentForm";
import { Sidebar, type CaregiverView } from "@/components/caregiver/Sidebar";
import { StockView } from "@/components/caregiver/StockView";
import { TodayView } from "@/components/caregiver/TodayView";

// El panel refleja el estado real de la planilla en cada carga.
export const dynamic = "force-dynamic";

const VIEWS: CaregiverView[] = ["hoy", "tratamientos", "stock", "historial"];

function parseView(value: string | undefined): CaregiverView {
  return VIEWS.includes(value as CaregiverView)
    ? (value as CaregiverView)
    : "hoy";
}

export default async function CaregiverPage({
  searchParams,
}: {
  searchParams: Promise<{ vista?: string }>;
}) {
  const { vista } = await searchParams;
  const view = parseView(vista);

  const state = await loadState();
  const alerts = buildAlerts(state);
  const today = buildTodayView(state);

  return (
    <div className="page-gradient min-h-screen px-[28px] pb-[48px] pt-[32px]">
      <div className="mx-auto flex max-w-[1400px] overflow-hidden rounded-6xl bg-white shadow-shell">
        <Sidebar active={view} medicationCount={state.medications.length} />

        <main className="relative min-w-0 flex-1 bg-white">
          <div className="flex flex-col gap-[26px] px-[38px] pb-[44px] pt-[34px]">
            <Header
              view={view}
              dateLabel={today.dateLabel}
              alerts={alerts}
              lowStockCount={buildStockView(state).filter((i) => i.low).length}
            />

            {view === "hoy" ? (
              <TodayView view={today} alerts={alerts} />
            ) : null}

            {view === "tratamientos" ? (
              <NewTreatmentForm today={state.today} />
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
    </div>
  );
}

function Header({
  view,
  dateLabel,
  alerts,
  lowStockCount,
}: {
  view: CaregiverView;
  dateLabel: string;
  alerts: ReturnType<typeof buildAlerts>;
  lowStockCount: number;
}) {
  const copy: Record<CaregiverView, { eyebrow: string; title: string }> = {
    hoy: { eyebrow: dateLabel, title: `Hoy, el día de ${PATIENT.name}` },
    tratamientos: {
      eyebrow: `Tratamientos de ${PATIENT.name}`,
      title: "Agregar un medicamento",
    },
    stock: { eyebrow: PATIENT.fullName, title: "Stock disponible" },
    historial: {
      eyebrow: `${PATIENT.fullName} · últimos 30 días`,
      title: "Historial",
    },
  };

  return (
    <header className="flex flex-wrap items-start justify-between gap-[24px]">
      <div>
        <div className="text-[13px] font-medium tracking-[.03em] text-ink-muted">
          {copy[view].eyebrow}
        </div>
        <h1 className="m-0 mt-[6px] text-[34px] font-bold leading-[1.15] tracking-[-.02em] text-ink">
          {copy[view].title}
        </h1>
      </div>

      <div className="flex items-center gap-[12px]">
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
