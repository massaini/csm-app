import { networkInterfaces } from 'node:os';
import type { NextConfig } from 'next';

// IPs deste computador na rede local: sem liberá-los, o `next dev` bloqueia o acesso pelo celular
// aos arquivos de desenvolvimento, o JavaScript não roda e a tela trava (só afeta o modo dev)
const ipsDaRede = Object.values(networkInterfaces())
  .flatMap((placas) => placas ?? [])
  .filter((p) => p.family === 'IPv4' && !p.internal)
  .map((p) => p.address);

const nextConfig: NextConfig = {
  // Páginas dependem da sessão do usuário e de dados em tempo real: sem Cache Components.
  agentRules: false,
  allowedDevOrigins: ipsDaRede,
  // não anuncia o framework nas respostas (cabeçalho X-Powered-By)
  poweredByHeader: false,
  // nos testes ponta a ponta o indicador do modo dev cobre botões no canto da tela
  // pasta própria para o E2E rodar com o `next dev` do desenvolvedor aberto ao mesmo tempo
  ...(process.env.E2E === '1' ? { devIndicators: false as const, distDir: '.next-e2e' } : {}),
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
};

export default nextConfig;
