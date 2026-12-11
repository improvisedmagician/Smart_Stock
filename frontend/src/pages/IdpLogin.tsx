import React, { useState, useRef, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Lock, Building2, Loader2, ArrowLeft, CheckCircle2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { authApi } from '../services/api';

export default function IdpLogin() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const clientId = searchParams.get('client_id') || 'smartstock-wms';
  const rawRedirectUri = searchParams.get('redirect_uri') || '/oauth/callback';
  const redirectUri =
    rawRedirectUri.startsWith('/oauth/callback') && !rawRedirectUri.startsWith('//')
      ? rawRedirectUri
      : '/oauth/callback';
  const state = searchParams.get('state') || '';
  const responseType = searchParams.get('response_type') || 'code';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [authSuccess, setAuthSuccess] = useState(false);
  const showDemoCredentials = import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEMO_LOGIN === 'true';
  const redirectTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current !== null) {
        window.clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  const fillCredentials = (usrEmail: string, usrPass: string) => {
    setEmail(usrEmail);
    setPassword(usrPass);
  };

  const handleIdpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const res = await authApi.oauthAuthorize({
        email: email.trim().toLowerCase(),
        password,
        clientId,
        redirectUri,
        state,
        responseType
      });

      setAuthSuccess(true);
      toast.success('Autenticação corporativa confirmada!');

      redirectTimerRef.current = window.setTimeout(() => {
        const fallback = `/oauth/callback?code=${encodeURIComponent(res.data.code || '')}&state=${encodeURIComponent(state)}`;
        const targetUrl = res.data.redirectUri || fallback;
        try {
          const parsed = new URL(targetUrl, window.location.origin);
          if (parsed.origin === window.location.origin) {
            if (targetUrl.startsWith('http://') || targetUrl.startsWith('https://')) {
              window.location.href = parsed.href;
            } else {
              navigate(`${parsed.pathname}${parsed.search}${parsed.hash}`);
            }
          } else {
            navigate(fallback);
          }
        } catch {
          navigate(fallback);
        }
      }, 600);

    } catch (error: any) {
      setLoading(false);
      const msg = error.response?.data?.error || error.response?.data?.message || 'Falha na autenticação corporativa.';
      toast.error(msg);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
        
        {/* Cabeçalho Corporativo Oficial do IdP */}
        <div className="p-8 pb-4 text-center border-b border-slate-100">
          <div className="w-12 h-12 bg-blue-50 text-blue-700 rounded-xl flex items-center justify-center mx-auto mb-3 shadow-sm border border-blue-100">
            <Building2 className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Portal de Identidade Corporativa</h1>
          <p className="text-xs text-slate-500 mt-1">
            Smart Stock Enterprise • Single Sign-On (SSO)
          </p>
        </div>

        <div className="p-8 pt-6">
          {authSuccess ? (
            <div className="py-8 text-center space-y-3">
              <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto animate-bounce" />
              <h2 className="text-base font-bold text-slate-900">Autenticação Concluída</h2>
              <p className="text-xs text-slate-500">
                Redirecionando com segurança para o Smart Stock WMS...
              </p>
              <Loader2 className="w-5 h-5 text-blue-600 animate-spin mx-auto mt-2" />
            </div>
          ) : (
            <form onSubmit={handleIdpSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">E-mail Corporativo</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="colaborador@smartstock.com"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Senha de Rede</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg shadow-sm text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 focus:outline-none transition-all disabled:opacity-60"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Entrar'}
              </button>

              {/* Botões Discretos de Teste / Demonstração */}
              {showDemoCredentials && (
                <div className="pt-4 border-t border-slate-100">
                  <p className="text-[11px] font-semibold text-slate-400 mb-2 text-center uppercase tracking-wider">
                    Contas de Demonstração
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => fillCredentials('admin@smartstock.com', 'admin123')}
                      className="p-2.5 border border-slate-200 bg-slate-50/70 hover:bg-slate-100 rounded-lg text-left transition-all"
                    >
                      <div className="text-xs font-bold text-slate-800">Gerente</div>
                      <div className="text-[10px] text-slate-500 font-mono truncate">admin@smartstock.com</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => fillCredentials('operador@smartstock.com', 'operador123')}
                      className="p-2.5 border border-slate-200 bg-slate-50/70 hover:bg-slate-100 rounded-lg text-left transition-all"
                    >
                      <div className="text-xs font-bold text-slate-800">Operador</div>
                      <div className="text-[10px] text-slate-500 font-mono truncate">operador@smartstock.com</div>
                    </button>
                  </div>
                </div>
              )}

              <div className="pt-3 text-center">
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Voltar ao aplicativo
                </button>
              </div>
            </form>
          )}

          {/* Rodapé de Segurança Corporativa */}
          <div className="mt-6 pt-4 border-t border-slate-100 text-center">
            <p className="text-[11px] text-slate-400 flex items-center justify-center gap-1.5">
              <Lock className="w-3 h-3 text-slate-400" /> Conexão protegida por criptografia de ponta a ponta
            </p>
          </div>

        </div>
      </div>
    </div>
  );
}
