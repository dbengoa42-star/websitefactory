import Link from "next/link";
export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-content-center justify-items-center gap-3 p-6 text-center">
      <h1 className="text-xl font-semibold">No encontramos esta página</h1>
      <p className="text-muted-foreground">Puede que se haya borrado o que no tengas acceso.</p>
      <Link href="/" className="text-info hover:underline">Volver al panel</Link>
    </main>
  );
}
