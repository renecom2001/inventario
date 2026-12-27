"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="page narrow stack">
      <h1>No se pudo cargar tu inventario</h1>
      <p>La base de datos no respondió. Tus datos no se han modificado.</p>
      <div><button className="primary" onClick={reset}>Intentar de nuevo</button></div>
    </main>
  );
}
