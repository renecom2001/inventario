import { Ghost } from "@/components/object";
import { ITEM_TYPES } from "@/lib/types";
import { LoginForm } from "./login-form";

export const metadata = { title: "Entrar" };

export default function LoginPage() {
  return (
    <main className="login">
      <div className="login-shelf" aria-hidden="true">{ITEM_TYPES.map((type) => <Ghost key={type} type={type} />)}</div>
      <div className="stack">
        <h1>Scaneo</h1>
        <p className="lead">Escribe tu contraseña para ver tu inventario.</p>
        <LoginForm />
      </div>
    </main>
  );
}
