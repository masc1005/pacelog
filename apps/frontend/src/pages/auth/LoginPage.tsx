import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Lock, Mail, AlertCircle, ShieldCheck, Activity } from 'lucide-react';

export const LoginPage: React.FC = () => {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const from = (location.state as any)?.from?.pathname || '/';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError('Por favor, informe seu e-mail e senha.');
      return;
    }

    setIsLoading(true);
    try {
      const res = await signIn(email.trim(), password);
      if (res.error) {
        setError(res.error);
      } else {
        navigate(from, { replace: true });
      }
    } catch {
      setError('Erro de conexão ao autenticar. Verifique sua rede e tente novamente.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex-1 min-h-dvh bg-[#070B11] text-[#F1F5F9] flex flex-col justify-center items-center p-4 sm:p-6 pt-[max(1.25rem,env(safe-area-inset-top,0px))] pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] relative overflow-hidden font-sans">
      <div className="path-line pointer-events-none" />

      <main className="w-full max-w-md relative z-10 flex flex-col gap-6">
        <header className="flex flex-col items-center text-center gap-3">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#0E1520] border border-white/[0.06]">
            <Activity className="h-3.5 w-3.5 text-[#C8FF47]" />
            <span className="font-mono text-[11px] tracking-[0.2em] text-[#F1F5F9] uppercase font-bold">
              PACELOG
            </span>
          </div>
          <div className="space-y-1.5">
            <h1 className="font-sans text-2xl sm:text-3xl font-bold text-[#F1F5F9] tracking-tight">
              Volte para o seu ritmo
            </h1>
            <p className="font-sans text-xs sm:text-sm text-[#94A3B8]">
              Registre seus treinos, acompanhe sua evolução e suba na sua árvore de talentos.
            </p>
          </div>
        </header>

        <div className="rounded-2xl bg-[#0E1520] border border-white/[0.06] p-5 sm:p-7">
          {error && (
            <div className="mb-5 p-3 rounded-xl bg-[#FF6B4A]/10 border border-[#FF6B4A]/25 text-[#FF6B4A] text-xs font-sans flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <Input
              id="login-email"
              label="E-mail"
              type="email"
              placeholder="atleta@pacelog.app"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              leftIcon={<Mail className="h-4 w-4" />}
              disabled={isLoading}
              required
            />

            <Input
              id="login-password"
              label="Senha"
              isPassword
              placeholder="••••••••"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              leftIcon={<Lock className="h-4 w-4" />}
              disabled={isLoading}
              required
            />

            <div className="flex items-center justify-between text-xs pt-0.5">
              <label className="flex items-center gap-2 text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer select-none">
                <input
                  type="checkbox"
                  defaultChecked
                  className="rounded bg-[#151E2C] border-white/10 text-[#C8FF47] focus:ring-[#C8FF47] h-4 w-4"
                />
                <span>Manter conectado</span>
              </label>

              <Link
                to="/forgot-password"
                className="text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9] transition-colors"
              >
                Esqueceu a senha?
              </Link>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              isLoading={isLoading}
              className="w-full mt-2"
            >
              Entrar
            </Button>
          </form>
        </div>

        <footer className="text-center">
          <p className="text-xs text-[#94A3B8]">
            Ainda não tem conta?{' '}
            <Link
              to="/register"
              className="text-[#C8FF47] hover:underline font-semibold"
            >
              Criar conta gratuita
            </Link>
          </p>
        </footer>

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#64748B]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#34D399] shrink-0" />
          <span>Dados isolados por atleta e protegidos com criptografia</span>
        </div>
      </main>
    </div>
  );
};
