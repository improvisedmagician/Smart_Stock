import React, { useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { ShieldCheck, Lock, Building2, ChevronDown, ChevronUp, Loader2, ArrowLeft, CheckCircle2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { authApi } from '../services/api';

export default function IdpLogin() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const clientId = searchParams.get('client_id') || 'smartstock-wms';
  const redirectUri = searchParams.get('redirect_uri') || '/oauth/callback';
  const scope = searchParams.get('scope') || 'openid profile email';
  const state = searchParams.get('state') || '';
  const responseType = searchParams.get('response_type') || 'code';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showInspector, setShowInspector] = useState(false);
  const [authSuccess, setAuthSuccess] = useState(false);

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
      toast.success('Credenciais corporativas validadas com sucesso pelo IdP!');

      // Pequena pausa para o usuário ver o feedback de autorização antes do redirecionamento
      setTimeout(() => {
        const targetUrl = res.data.redirectUri || `/oauth/callback?code=${res.data.code}&state=${state}`;
        if (targetUrl.startsWith('http://') || targetUrl.startsWith('https://')) {
          window.location.href = targetUrl;
        } else {
          navigate(targetUrl);
        }
      }, 700);

    } catch (error: any) {
      setLoading(false);
      const msg = error.response?.data?.error || error.response?.data?.message || 'Falha na autenticação corporativa do IdP.';
      toast.error(msg);
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        
        {/* Header do Provedor de Identidade (IdP) */}
        <div className="bg-gradient-to-r from-blue-700 via-indigo-700 to-blue-800 p-6 text-white text-center relative">
          <div className="inline-flex p-3 bg-white/10 backdrop-blur-md rounded-2xl mb-3 shadow-inner">
            <Building2 className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-xl font-bold tracking-tight">Portal de Identidade Corporativa (IdP)</h1>
          <p className="text-xs text-blue-100 mt-1 flex items-center justify-center gap-1.5 font-medium">
            <Lock className="w-3.5 h-3.5" /> Servidor OAuth 2.0 & OpenID Connect
          </p>

          <div className="mt-3 inline-flex items-center gap-1.5 px-2.5 py-1 bg-white/20 rounded-full text-[11px] font-mono tracking-wide">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            Domínio: @smartstock.com
          </div>
        </div>

        <div className="p-6">
          {/* Card de Informações Técnicas do Handshake OIDC (Para Avaliação/Banca) */}
          <div className="mb-5 bg-slate-50 border border-slate-200 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowInspector(!showInspector)}
              className="w-full flex items-center justify-between px-3.5 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <span className="flex items-center gap-1.5 font-mono text-[11px] text-blue-700">
                <ShieldCheck className="w-3.5 h-3.5" /> Handshake OIDC (RFC 6749)
              </span>
              {showInspector ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>

            {showInspector && (
              <div className="p-3 bg-slate-900 text-slate-300 font-mono text-[10px] space-y-1.5 border-t border-slate-200">
                <div><span className="text-emerald-400">client_id:</span> {clientId}</div>
                <div><span className="text-emerald-400">response_type:</span> {responseType}</div>
                <div><span className="text-emerald-400">redirect_uri:</span> {redirectUri}</div>
                <div><span className="text-emerald-400">scope:</span> {scope}</div>
                {state && <div><span className="text-emerald-400">state:</span> {state}</div>}
              </div>
            )}
          </div>

          {authSuccess ? (
            <div className="py-8 text-center space-y-3">
              <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto animate-bounce" />
              <h2 className="text-base font-bold text-gray-900">Autenticado com Sucesso!</h2>
              <p className="text-xs text-gray-500">
                Emitindo Código de Autorização temporário e redirecionando de volta ao Smart Stock WMS...
              </p>
              <Loader2 className="w-5 h-5 text-blue-600 animate-spin mx-auto mt-2" />
            </div>
          ) : (
            <form onSubmit={handleIdpSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">E-mail Corporativo do IdP</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="usuario@smartstock.com"
                  className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all outline-none"
                />
                <span className="text-[10px] text-gray-400 mt-0.5 block">Exclusivo para contas corporativas autorizadas.</span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Senha Corporativa</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl shadow-md text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 focus:outline-none transition-all disabled:opacity-60"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Autenticar e Conceder Acesso (IdP)'}
              </button>

              {/* Botões de Acesso Rápido para Testes */}
              <div className="pt-3 border-t border-gray-100">
                <p className="text-[11px] font-semibold text-gray-500 mb-2 text-center uppercase tracking-wider">
                  Credenciais de Demonstração (IdP)
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => fillCredentials('admin@smartstock.com', 'admin123')}
                    className="p-2 border border-blue-200 bg-blue-50/60 hover:bg-blue-50 rounded-lg text-left transition-all"
                  >
                    <div className="text-[11px] font-bold text-blue-900">Gerente</div>
                    <div className="text-[9px] text-blue-700 font-mono truncate">admin@smartstock.com</div>
                    <div className="text-[9px] text-gray-500 font-mono">admin123</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => fillCredentials('operador@smartstock.com', 'operador123')}
                    className="p-2 border border-amber-200 bg-amber-50/60 hover:bg-amber-50 rounded-lg text-left transition-all"
                  >
                    <div className="text-[11px] font-bold text-amber-900">Operador</div>
                    <div className="text-[9px] text-amber-700 font-mono truncate">operador@smartstock.com</div>
                    <div className="text-[9px] text-gray-500 font-mono">operador123</div>
                  </button>
                </div>
              </div>

              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="inline-flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-800 transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Cancelar e voltar ao Smart Stock
                </button>
              </div>
            </form>
          )}

        </div>
      </div>
    </div>
  );
}
