import { PatientDemoShell } from "@/components/patient/PatientDemoShell";
import { PATIENT } from "@/lib/seed";
import { loadState } from "@/lib/service";
import { buildPatientView } from "@/lib/views";

export const dynamic = "force-dynamic";

export default async function PatientPage() {
  const state = await loadState();
  const view = buildPatientView(state);

  return <PatientDemoShell view={view} patientName={PATIENT.name} />;
}
