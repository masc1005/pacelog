import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { User, Mail, Lock, AlertCircle, ShieldCheck, ArrowLeft } from 'lucide-react';

export const RegisterPage: React.FC = () => {
  const { signUp } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Informe seu nome ou apelido de atleta.');
      return;
    }

    if (!email.trim() || !password) {
      setError('Preencha e-mail e senha.');
      return;
    }

    if (password.length < 8) {
      setError('A senha deve conter ao menos 8 caracteres.');
      return;
    }

    if (password !== confirmPassword) {
      setError('A confirmação de senha não confere.');
      return;
    }

    setIsLoading(true);
    try {
      const res = await signUp(name.trim(), email.trim(), password);
      if (res.error) {
        setError(res.error);
      } else {
        navigate('/onboarding', { replace: true });
      }
    } catch {
      setError('Erro de conexão ao criar sua conta. Verifique sua rede e tente novamente.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex-1 min-h-dvh bg-[#070B11] text-[#F1F5F9] flex flex-col justify-center items-center p-4 sm:p-6 pt-[max(1.25rem,env(safe-area-inset-top,0px))] pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] relative overflow-hidden font-sans">
      <div className="path-line pointer-events-none" />

      <main className="w-full max-w-md relative z-10 flex flex-col gap-5">
        <header className="flex items-center justify-between w-full">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#94A3B8] hover:text-[#F1F5F9] transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Entrar
          </Link>
          <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#94A3B8]">
            PACELOG · NOVO ATLETA
          </span>
        </header>

        <section className="space-y-1">
          <h1 className="font-sans text-2xl sm:text-3xl font-bold text-[#F1F5F9] tracking-tight">
            Crie sua conta de atleta
          </h1>
          <p className="font-sans text-xs sm:text-sm text-[#94A3B8]">
            Em seguida vamos calibrar seus esportes e montar sua Árvore de Talentos.
          </p>
        </section>

        <div className="rounded-2xl bg-[#0E1520] border border-white/[0.06] p-5 sm:p-7">
          {error && (
            <div className="mb-5 p-3 rounded-xl bg-[#FF6B4A]/10 border border-[#FF6B4A]/25 text-[#FF6B4A] text-xs font-sans flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <Input
              id="register-name"
              label="Nome ou apelido"
              placeholder="Ex: Leoni"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              leftIcon={<User className="h-4 w-4" />}
              disabled={isLoading}
              required
            />

            <Input
              id="register-email"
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
              id="register-password"
              label="Senha (mín. 8 caracteres)"
              isPassword
              placeholder="••••••••"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              leftIcon={<Lock className="h-4 w-4" />}
              disabled={isLoading}
              required
            />

            <Input
              id="register-confirm-password"
              label="Confirmar senha"
              isPassword
              placeholder="••••••••"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              leftIcon={<Lock className="h-4 w-4" />}
              disabled={isLoading}
              required
            />

            <Button
              type="submit"
              variant="primary"
              size="lg"
              isLoading={isLoading}
              className="w-full mt-2"
            >
              Criar conta e calibrar perfil
            </Button>
          </form>
        </div>

        <footer className="text-center">
          <p className="text-xs text-[#94A3B8]">
            Já tem conta?{' '}
            <Link to="/login" className="text-[#C8FF47] hover:underline font-semibold">
              Fazer login
            </Link>
          </p>
        </footer>

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#64748B]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#34D399] shrink-0" />
          <span>Conformidade LGPD e dados isolados por atleta</span>
        </div>
      </main>
    </div>
  );
};
