# Soleira — operação de entrada para eventos

Aplicação web instalável para consultar credenciais, validar entradas, acompanhar participantes e manter uma fila local quando a conexão falha.

- **Aplicação:** https://soleira-l15i.netlify.app
- **API:** `https://soleira-api.adentra-demo.workers.dev`
- **Banco:** Cloudflare D1 `soleira-demo`, vinculado ao Worker `soleira-api`

## Visão geral

- O Worker inicializa as tabelas `events`, `participants` e `checkins` no primeiro acesso e carrega o conjunto fictício da demonstração uma única vez.
- A API fornece o estado inicial, grava cadastros e alterações de participantes, confirma check-ins e mantém o histórico no D1.
- Check-ins e alterações iniciados sem conexão ficam no IndexedDB do aparelho e podem ser sincronizados depois. A API bloqueia check-ins duplicados por ingresso e por identificador de operação.
- A interface é estática e publicada a partir de `dist/`. O service worker guarda o shell, as imagens e os ícones PNG para uso offline.

## Acessos e dados

A tela de entrada oferece perfis demonstrativos de Organização e Equipe de entrada. Eles não autenticam usuários nem protegem a API. O conteúdo inicial é fictício e marcado como demonstração no rodapé. **Não use nomes, contatos ou dados de participantes reais nesta versão pública.**

## Rodar localmente

1. Sirva a pasta `dist` por HTTPS ou em `localhost`, por exemplo: `python3 -m http.server 8000 --directory dist`.
2. Abra `http://localhost:8000` e percorra a landing, os perfis, o check-in, participantes, histórico e fila offline.
3. Para validar persistência, cadastre um participante ou confirme uma credencial e atualize a página; com conexão ativa, os dados são lidos do Cloudflare D1.
4. A câmera exige HTTPS/localhost e permissão do navegador. A busca manual continua disponível se a câmera ou a API BarcodeDetector não estiverem disponíveis.

## Publicação

- `netlify.toml` publica `dist` sem etapa de build.
- `dist/_headers` define a política de segurança e os cabeçalhos de cache. A diretiva `script-src 'self'` permite os scripts locais e bloqueia o selo injetado do Netlify, que usa script inline.
- `worker/wrangler.toml` define o Worker e a ligação ao banco D1. Para atualizações futuras, publique o Worker e o site em etapas separadas, verificando a origem `https://soleira-l15i.netlify.app` na lista CORS.

## Identidade visual

- Verde telha `#204C48`, orquídea `#C7ADEA`, porcelana `#F6F4EF`, carvão `#252A2B` e pedra `#D9D7D2`.
- Logo e ícones de interface em PNG; a marca principal mantém transparência.
- Interface mobile-first, com navegação compacta, cards interativos e tipografia local, sem fontes externas.

Desenvolvido por LMX Soluções Digitais / Segundo Almeida.
