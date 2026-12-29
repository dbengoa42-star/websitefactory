"use client";
import { Button } from "@/components/ui/button";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div role="alert" className="grid justify-items-start gap-3 py-16">
      <h1 className="text-xl font-semibold">No hemos podido cargar esta pantalla</h1>
      <p className="text-muted-foreground">Tus datos están a salvo. Vuelve a intentarlo y, si se repite, revisa la conexión con la base de datos.</p>
      <Button onClick={reset}>Reintentar</Button>
    </div>
  );
}
