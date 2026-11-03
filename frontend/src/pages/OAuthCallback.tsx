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

  const [statusText, setStatusText] = useState('Processando Autorização OpenID Connect...');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const executedRef = useRef(false);

  useEffect(() => {
    if (executedRef.current) return;
    executedRef.current = true;

    if (!code) {
      setErrorMsg('Nenhum código de autorização foi fornecido na URL de callback.');
      return;
    }

    const exchangeCode = async () => {
      try {
        setStatusText('Trocando código de autorização por sessão segura...');
        const res = await authApi.oauthCallback({ code, provider: 'openid-connect' });

        const { token, user } = res.data;
        login(token, user);
        toast.success(`Autenticação SSO concluída com sucesso! Bem-vindo(a), ${user.name}!`);

        const targetRoute = user.role === 'GERENTE' ? '/dashboard' : '/batches';
        navigate(targetRoute, { replace: true });
      } catch (err: any) {
        const message = err.response?.data?.error || err.response?.data?.message || 'Falha ao trocar o código de autorização OIDC.';
        setErrorMsg(message);
        toast.error(message);
      }
    };

    exchangeCode();
  }, [code, login, navigate]);

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-8 text-center space-y-5">
        
        {errorMsg ? (
          <div className="space-y-4">
            <div className="w-14 h-14 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto shadow-sm">
              <AlertCircle className="w-8 h-8" />
            </div>
            <h2 className="text-lg font-bold text-gray-900">Falha na Autenticação SSO</h2>
            <p className="text-xs text-red-600 font-medium bg-red-50 p-3 rounded-lg border border-red-200 text-left">
              {errorMsg}
            </p>
            <button
              onClick={() => navigate('/login')}
              className="inline-flex items-center gap-2 px-4 py-2 bg-slate-800 text-white text-xs font-semibold rounded-lg hover:bg-slate-700 transition-colors shadow"
            >
              <ArrowLeft className="w-4 h-4" /> Voltar ao Login
            </button>
          </div>
        ) : (
          <div className="space-y-4 py-4">
            <div className="w-16 h-16 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mx-auto shadow-inner relative">
              <ShieldCheck className="w-8 h-8" />
              <span className="absolute -top-1 -right-1 flex h-4 w-4">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-4 w-4 bg-blue-600"></span>
              </span>
            </div>

            <div>
              <h2 className="text-base font-bold text-gray-900">OAuth 2.0 / OpenID Connect</h2>
              <p className="text-xs text-gray-500 mt-1 font-medium">{statusText}</p>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-left font-mono text-[11px] text-slate-600 space-y-1">
              <div><span className="text-blue-600 font-bold">code:</span> {code ? `${code.slice(0, 16)}...` : 'N/A'}</div>
              {state && <div><span className="text-blue-600 font-bold">state:</span> {state}</div>}
              <div><span className="text-emerald-600 font-bold">status:</span> Verificando no Provedor...</div>
            </div>

            <Loader2 className="w-6 h-6 text-blue-600 animate-spin mx-auto" />
          </div>
        )}

      </div>
    </div>
  );
}
