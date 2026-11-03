import { useEffect, useState, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Loader2, ShieldCheck, AlertCircle, ArrowLeft } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';
import { authApi } from '../services/api';

export default function OAuthCallback() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { login } = useAuth();

  const code = searchParams.get('code');
  const state = searchParams.get('state');
  const isGoogle = state === 'google';

  const [statusText, setStatusText] = useState(
    isGoogle ? 'Validando autenticação junto ao Google Identity...' : 'Autenticando sessão corporativa...'
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const executedRef = useRef(false);

  useEffect(() => {
    if (executedRef.current) return;
    executedRef.current = true;

    if (!code) {
      setErrorMsg('Código de autorização não identificado na resposta do IdP.');
      return;
    }

    const exchangeCode = async () => {
      try {
        setStatusText(
          isGoogle
            ? 'Trocando código de autorização com os servidores Google...'
            : 'Validando credenciais com o Provedor de Identidade...'
        );
        const provider = isGoogle ? 'google' : 'openid-connect';
        const res = await authApi.oauthCallback({ code, provider });

        const { token, user } = res.data;
        login(token, user);
        toast.success(`Acesso concedido via ${res.data.provider === 'google' ? 'Google' : 'SSO'}! Bem-vindo(a), ${user.name}!`);

        const targetRoute = user.role === 'GERENTE' ? '/dashboard' : '/batches';
        navigate(targetRoute, { replace: true });
      } catch (err: any) {
        const message = err.response?.data?.error || err.response?.data?.message || 'Falha ao validar a sessão com o IdP.';
        setErrorMsg(message);
        toast.error(message);
      }
    };

    exchangeCode();
  }, [code, isGoogle, login, navigate]);

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-slate-200 p-8 text-center space-y-6">
        
        {errorMsg ? (
          <div className="space-y-4">
            <div className="w-14 h-14 bg-red-50 text-red-600 rounded-full flex items-center justify-center mx-auto border border-red-100 shadow-sm">
              <AlertCircle className="w-7 h-7" />
            </div>
            <h2 className="text-lg font-bold text-slate-900">Falha na Autenticação</h2>
            <p className="text-xs text-red-600 font-medium bg-red-50 p-3 rounded-lg border border-red-200 text-left">
              {errorMsg}
            </p>
            <button
              onClick={() => navigate('/login')}
              className="inline-flex items-center gap-2 px-4 py-2 bg-slate-800 text-white text-xs font-semibold rounded-lg hover:bg-slate-700 transition-colors shadow-sm"
            >
              <ArrowLeft className="w-4 h-4" /> Voltar ao Login
            </button>
          </div>
        ) : (
          <div className="space-y-4 py-4">
            <div className="w-16 h-16 bg-blue-50 text-blue-700 rounded-2xl flex items-center justify-center mx-auto shadow-sm border border-blue-100">
              <ShieldCheck className="w-8 h-8" />
            </div>

            <div>
              <h2 className="text-base font-bold text-slate-900">Single Sign-On (SSO)</h2>
              <p className="text-xs text-slate-500 mt-1 font-medium">{statusText}</p>
            </div>

            <div className="pt-2">
              <Loader2 className="w-6 h-6 text-blue-600 animate-spin mx-auto" />
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
