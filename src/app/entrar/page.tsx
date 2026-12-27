import { LoginForm } from "./login-form";

export const metadata = { title: "Entrar" };

export default function LoginPage() {
  return (
    <main className="page stack" style={{ maxWidth: "26rem", paddingTop: "18vh" }}>
      <h1>Scaneo</h1>
      <p className="muted">Escribe tu contraseña para ver tu inventario.</p>
      <LoginForm />
    </main>
  );
}
