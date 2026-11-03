import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Warehouse, Loader2, ShieldCheck, UserCheck, UserPlus, LogIn } from 'lucide-react';
import toast from 'react-hot-toast';
import { authApi } from '../services/api';
import { Modal } from '../components/ui/Modal';

export default function Login() {
  const [isRegisterMode, setIsRegisterMode] = useState(false);
  const [isSsoModalOpen, setIsSsoModalOpen] = useState(false);
  const [customSsoEmail, setCustomSsoEmail] = useState('');
  
  // Login fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  
  // Register fields
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regRole, setRegRole] = useState<'OPERADOR' | 'GERENTE'>('OPERADOR');

  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleOAuthLogin = async (ssoEmail: string, ssoName?: string) => {
    const cleanEmail = ssoEmail.trim().toLowerCase();
    if (!cleanEmail.endsWith('@smartstock.com')) {
      toast.error('Acesso negado: apenas contas corporativas @smartstock.com são autorizadas via SSO.');
      return;
    }
    setLoading(true);
    try {
      const res = await authApi.oauthLogin({
        provider: 'google',
        email: cleanEmail,
        name: ssoName || cleanEmail.split('@')[0]
      });
      login(res.data.token, res.data.user);
      toast.success(`Autenticado via SSO Corporativo (${res.data.user.email})!`);
      setIsSsoModalOpen(false);
      const targetRoute = res.data.user.role === 'GERENTE' ? '/dashboard' : '/batches';
      navigate(targetRoute);
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Erro na autenticação OAuth2');
    } finally {
      setLoading(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await authApi.login({ email, password });
      login(res.data.token, res.data.user);
      toast.success(`Bem-vindo(a), ${res.data.user.name || res.data.user.email}!`);
      const targetRoute = res.data.user.role === 'GERENTE' ? '/dashboard' : '/batches';
      navigate(targetRoute);
    } catch (error: any) {
      const msg = error.response?.data?.error || error.response?.data?.message || 'Não foi possível conectar ao servidor. Verifique se o backend está ativo.';
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await authApi.register({
        name: regName,
        email: regEmail,
        password: regPassword,
        role: regRole
      });
      toast.success('Usuário cadastrado com sucesso! Realizando login...');
      
      // Auto login logo após cadastro
      const res = await authApi.login({ email: regEmail, password: regPassword });
      login(res.data.token, res.data.user);
      const targetRoute = res.data.user.role === 'GERENTE' ? '/dashboard' : '/batches';
      navigate(targetRoute);
    } catch (error: any) {
      const msg = error.response?.data?.error || error.response?.data?.message || 'Erro ao cadastrar usuário.';
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const fillCredentials = (userEmail: string, userPass: string) => {
    setEmail(userEmail);
    setPassword(userPass);
    setIsRegisterMode(false);
    toast.success(`Credenciais de ${userEmail.startsWith('admin') ? 'Gerente' : 'Operador'} preenchidas!`);
  };

  return (
    <div className="flex items-center justify-center min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-4">
      <div className="w-full max-w-md p-8 bg-white rounded-2xl shadow-2xl border border-slate-100">
        
        {/* Header com Logo */}
        <div className="flex flex-col items-center mb-6">
          <div className="p-3 mb-3 bg-blue-50 rounded-2xl border border-blue-100">
            <Warehouse className="w-10 h-10 text-primary" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Smart Stock WMS</h1>
          <p className="text-sm text-gray-500 mt-1">
            {isRegisterMode ? 'Crie uma nova conta de acesso' : 'Autenticação e Controle de Acesso'}
          </p>
        </div>

        {/* Abas Alternar entre Login e Cadastro */}
        <div className="flex rounded-lg bg-gray-100 p-1 mb-6">
          <button
            type="button"
            onClick={() => setIsRegisterMode(false)}
            className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold rounded-md transition-all ${
              !isRegisterMode ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            <LogIn className="w-3.5 h-3.5" />
            Entrar
          </button>
          <button
            type="button"
            onClick={() => setIsRegisterMode(true)}
            className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold rounded-md transition-all ${
              isRegisterMode ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            Criar Conta
          </button>
        </div>

        {!isRegisterMode ? (
          /* Formulário de Login */
          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">E-mail Corporativo</label>
              <input 
                type="email" 
                required 
                value={email} 
                onChange={e => setEmail(e.target.value)} 
                className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all outline-none" 
                placeholder="seu.email@smartstock.com" 
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Senha</label>
              <input 
                type="password" 
                required 
                value={password} 
                onChange={e => setPassword(e.target.value)} 
                className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all outline-none" 
                placeholder="••••••••" 
              />
            </div>

            <button 
              type="submit" 
              disabled={loading} 
              className="w-full flex items-center justify-center py-2.5 px-4 rounded-lg shadow text-sm font-semibold text-white bg-primary hover:bg-blue-700 focus:outline-none transition-all disabled:opacity-60"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Entrar no Sistema'}
            </button>
          </form>
        ) : (
          /* Formulário de Cadastro */
          <form onSubmit={handleRegisterSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Nome Completo</label>
              <input 
                type="text" 
                required 
                value={regName} 
                onChange={e => setRegName(e.target.value)} 
                className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all outline-none" 
                placeholder="Ex: Carlos Silva" 
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">E-mail</label>
              <input 
                type="email" 
                required 
                value={regEmail} 
                onChange={e => setRegEmail(e.target.value)} 
                className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all outline-none" 
                placeholder="carlos@smartstock.com" 
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Senha</label>
              <input 
                type="password" 
                required 
                value={regPassword} 
                onChange={e => setRegPassword(e.target.value)} 
                className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all outline-none" 
                placeholder="••••••••" 
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Perfil de Acesso (RBAC)</label>
              <select 
                value={regRole} 
                onChange={e => setRegRole(e.target.value as any)}
                className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all outline-none bg-white"
              >
                <option value="OPERADOR">Operador Logístico (Inventário, Entrada, Saída)</option>
                <option value="GERENTE">Gerente de Suprimentos (Acesso Total + Dashboard + Compras)</option>
              </select>
            </div>

            <button 
              type="submit" 
              disabled={loading} 
              className="w-full flex items-center justify-center py-2.5 px-4 rounded-lg shadow text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 focus:outline-none transition-all disabled:opacity-60"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Cadastrar e Entrar'}
            </button>
          </form>
        )}

        {/* Separador */}
        <div className="relative my-5">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-gray-200" />
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-white px-2 text-gray-400 font-semibold tracking-wider">Acesso Rápido de Teste</span>
          </div>
        </div>

        {/* Botões de Preenchimento Rápido */}
        <div className="grid grid-cols-2 gap-2 mb-4">
          <button
            type="button"
            onClick={() => fillCredentials('admin@smartstock.com', 'admin123')}
            className="flex flex-col items-start p-2.5 bg-blue-50/60 hover:bg-blue-50 border border-blue-200 rounded-xl transition-all text-left group"
          >
            <div className="flex items-center gap-1.5 text-xs font-bold text-blue-900 mb-0.5">
              <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
              Gerente
            </div>
            <span className="text-[10px] text-blue-700 font-mono truncate w-full">admin@smartstock.com</span>
            <span className="text-[10px] text-gray-500 font-mono">admin123</span>
          </button>

          <button
            type="button"
            onClick={() => fillCredentials('operador@smartstock.com', 'operador123')}
            className="flex flex-col items-start p-2.5 bg-amber-50/60 hover:bg-amber-50 border border-amber-200 rounded-xl transition-all text-left group"
          >
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900 mb-0.5">
              <UserCheck className="w-3.5 h-3.5 text-amber-600" />
              Operador
            </div>
            <span className="text-[10px] text-amber-700 font-mono truncate w-full">operador@smartstock.com</span>
            <span className="text-[10px] text-gray-500 font-mono">operador123</span>
          </button>
        </div>

        {/* Botão SSO OAuth2 / OpenID */}
        <button
          type="button"
          disabled={loading}
          onClick={() => setIsSsoModalOpen(true)}
          className="w-full flex items-center justify-center gap-2 py-2 px-3 border border-gray-200 rounded-lg text-xs font-medium text-gray-700 bg-gray-50 hover:bg-gray-100 transition-colors"
        >
          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24">
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
          </svg>
          Entrar via SSO Corporativo (OAuth2 / OpenID)
        </button>

      </div>

      {/* Modal Seletor de Contas SSO / Provedor Corporativo */}
      <Modal 
        isOpen={isSsoModalOpen} 
        onClose={() => setIsSsoModalOpen(false)} 
        title="Autenticação Corporativa (SSO OAuth2 / OIDC)"
      >
        <div className="space-y-4">
          <div className="flex items-center gap-3 p-3 bg-blue-50/80 border border-blue-200 rounded-xl">
            <div className="p-2 bg-white rounded-lg shadow-sm flex-shrink-0">
              <svg className="w-5 h-5" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
              </svg>
            </div>
            <div>
              <p className="text-xs font-bold text-blue-900">Google Workspace / OpenID Connect</p>
              <p className="text-[11px] text-blue-700">Escolha uma conta para iniciar sessão no Smart Stock WMS:</p>
            </div>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => handleOAuthLogin('admin@smartstock.com', 'Administrador')}
              disabled={loading}
              className="w-full flex items-center justify-between p-3 border border-gray-200 hover:border-blue-400 hover:bg-blue-50/50 rounded-xl transition-all text-left group"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-xs">
                  A
                </div>
                <div>
                  <p className="text-xs font-bold text-gray-800 group-hover:text-blue-900">Administrador</p>
                  <p className="text-[11px] text-gray-500 font-mono">admin@smartstock.com</p>
                </div>
              </div>
              <span className="text-[10px] font-semibold text-blue-700 bg-blue-100/70 px-2 py-0.5 rounded-full border border-blue-200">GERENTE</span>
            </button>

            <button
              type="button"
              onClick={() => handleOAuthLogin('operador@smartstock.com', 'Estoquista João')}
              disabled={loading}
              className="w-full flex items-center justify-between p-3 border border-gray-200 hover:border-amber-400 hover:bg-amber-50/50 rounded-xl transition-all text-left group"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-amber-100 text-amber-700 font-bold flex items-center justify-center text-xs">
                  O
                </div>
                <div>
                  <p className="text-xs font-bold text-gray-800 group-hover:text-amber-900">Estoquista João</p>
                  <p className="text-[11px] text-gray-500 font-mono">operador@smartstock.com</p>
                </div>
              </div>
              <span className="text-[10px] font-semibold text-amber-700 bg-amber-100/70 px-2 py-0.5 rounded-full border border-amber-200">OPERADOR</span>
            </button>
          </div>

          {/* Opção de outro e-mail */}
          <div className="border-t border-gray-100 pt-3">
            <label className="block text-[11px] font-semibold text-gray-700 mb-1.5">Ou informe outro e-mail corporativo:</label>
            <div className="flex gap-2">
              <input
                type="email"
                value={customSsoEmail}
                onChange={e => setCustomSsoEmail(e.target.value)}
                placeholder="usuario@smartstock.com"
                className="flex-1 px-3 py-1.5 text-xs border border-gray-300 rounded-lg outline-none focus:ring-1 focus:ring-primary focus:border-primary"
              />
              <button
                type="button"
                disabled={loading || !customSsoEmail}
                onClick={() => handleOAuthLogin(customSsoEmail)}
                className="px-3.5 py-1.5 bg-primary text-white text-xs font-semibold rounded-lg hover:bg-primary/90 transition-all disabled:opacity-50"
              >
                {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Acessar'}
              </button>
            </div>
          </div>

          <p className="text-[10px] text-gray-400 text-center leading-relaxed">
            ℹ️ <strong>Ambiente de Homologação / Demonstração:</strong> Simula o consentimento OIDC. Em produção, este botão executa o redirecionamento para o endpoint seguro do Google Workspace com PKCE.
          </p>
        </div>
      </Modal>

    </div>
  );
}
