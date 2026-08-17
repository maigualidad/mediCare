import { redirect } from "next/navigation";

import { PatientDemoShell } from "@/components/patient/PatientDemoShell";
import { readRole } from "@/lib/role";
import { loadState } from "@/lib/service";
import { buildPatientView } from "@/lib/views";

export const dynamic = "force-dynamic";

export default async function PatientPage() {
  // Un dispositivo sin vincular no ve la medicación de nadie. Importa además
  // porque el manifest arranca la app instalada justo acá (RF-1.4).
  if ((await readRole()) === null) redirect("/bienvenida");

  const state = await loadState();
  const view = buildPatientView(state);

  return <PatientDemoShell view={view} patientName={view.patientName} />;
}
