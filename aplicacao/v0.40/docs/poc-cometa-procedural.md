# Prova de conceito do cometa procedural

## Base e escopo

A publicação 138 do Sites usa a v0.64, commit de origem `fb94cadcea63f2ee83cdd3076335979d5d883ade`. Os 493 arquivos da aplicação em `aplicacao/v0.40` do GitHub no commit `d8dd815bad1b4c9c24c803a85809b2d8aaaf690b` conferem com a fonte do Sites. O protótipo está na branch `dev/poc-cometa-procedural`. O endereço público continua na publicação 138.

Na v0.64, a biblioteca monta `OrbitalComet` entre o cabeçalho e a listagem. O componente ocupa um retângulo com altura própria, fundo, borda e vinheta. Os três planos repetem caminhos SVG com transformações CSS. O protótipo desloca a cena para trás da interface e aproveita os controles de PDFs existentes em `app/page.tsx`. A implementação SVG anterior permanece no código.

## Técnica

- **Composição.** A camada começa junto ao cabeçalho global, atravessa o cabeçalho da biblioteca e se dissolve na altura dos documentos. Ela ocupa a largura disponível e usa máscara gradual. O núcleo fica mais próximo da direita e a trajetória ganha inclinação em telas estreitas. A interface usa os tokens originais no claro e no escuro. O canvas ignora ponteiro e fica fora da árvore de acessibilidade.
- **Núcleo e coma.** Uma elipsoide projetada usa harmônicos e ruído para deformar a silhueta. A iluminação usa uma normal calculada de acordo com o relevo e varia com a rotação. A coma combina decaimento radial, ruído em movimento e assimetria ao redor do núcleo.
- **Cauda.** O shader advecta ruído coerente ao longo de curvas de gás e poeira. Filamentos, densidade, largura e dissipação variam ao longo do percurso. A poeira quente tem uma curva e velocidade próprias. A geometria nasce em tempo de execução.
- **Campo estelar.** Um buffer procedural semeia até 289 pontos no desktop e 136 em largura compacta, incluindo as partículas da cauda. Três grupos de estrelas usam velocidades e faixas de profundidade diferentes. Cada posição é projetada através de sua distância à câmera. Os pontos perdem opacidade antes de completar o ciclo.
- **Renderização e ciclo de vida.** Duas chamadas de desenho WebGL compõem o campo de partículas e a passagem de fragmentos do cometa. O pacote gráfico é importado ao entrar na área. A qualidade pode descer por quatro níveis se a média de 30 intervalos passa de 34 ms. O buffer tem teto de 610 mil pixels no desktop, 250 mil em largura compacta e DPR de 1,35. Ao sair da viewport, ocultar a aba ou ativar movimento reduzido, o relógio pausa. Ao sair da biblioteca, o loop, os observadores, os buffers, os programas e o contexto são liberados.
- **Fallback.** Canvas 2D gera o corpo e a porção difusa em memória e redesenha os filamentos, as estrelas e a poeira. A animação limita os desenhos a cerca de 30 por segundo. Falha ao criar o contexto, falta da extensão de vértices no WebGL 1 ou perda de contexto usa o caminho 2D. Se a criação de Canvas 2D também falhar, o fundo de CSS ainda integra o cabeçalho à lista.

## Escolha da tecnologia

| Candidata | Adequação |
| --- | --- |
| OGL 1.0.11 + GLSL | Biblioteca ESM sob Unlicense, sem dependências transitivas. A cena usa `Renderer`, `Program`, `Geometry` e `Mesh`, sem texturas ou modelos externos. A dimensão do chunk específico após o build é de cerca de 53 kB antes da compressão. O browser inicializa o renderizador. |
| Three.js | A API de cenas, câmera e materiais é adequada a modelos e iluminação 3D. A composição projetada do protótipo precisaria apenas de parte dessa API. A versão atual do WebGLRenderer pede WebGL 2. |
| PixiJS 8 | Motor 2D com renderizadores WebGL e WebGPU, partículas, filtros e gerenciamento de cena. Pode compor a interface visual, com mais infraestrutura do que as duas passagens usadas aqui. |

OGL é a única dependência nova. O build Vinext gera o bundle do navegador e o Worker em ambientes distintos. O backend Cloudflare continua entregando dados e arquivos como antes da prova de conceito.

Foram consultados a [API e os exemplos do OGL](https://github.com/oframe/ogl), os [metadados do OGL](https://github.com/oframe/ogl/blob/master/package.json), o [WebGLRenderer do Three.js](https://threejs.org/docs/pages/WebGLRenderer.html), os [renderizadores do PixiJS](https://pixijs.com/8.x/guides/components/renderers), as [boas práticas WebGL](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices) e os [ambientes Vite no Cloudflare](https://developers.cloudflare.com/workers/vite-plugin/reference/vite-environments/).

## Validação

| Caso | Resultado |
| --- | --- |
| Biblioteca real no Chromium | Layout desktop em 1240 × 826 e viewport de 390 × 844. Temas escuro e claro. O fundo segue atrás dos títulos e filtros, com o núcleo fora da área dos botões. |
| PDFs de demonstração | Busca e categorias filtraram documentos. Prévia abriu o documento em iframe. Adição, download e remoção passaram com um PDF local de teste. |
| Movimento | Renderização contínua do céu, filamentos e poeira gravada no Chromium. Saída da viewport e evento de aba oculta emulado pausaram o loop. Movimento reduzido emulado produziu capturas de pixels idênticos entre instantes. |
| Ciclo de vida | Sair da biblioteca desmontou a camada. Retornar ao Orbital remontou um único canvas. A biblioteca em Clássico continuou sendo uma interface HTML sem o efeito. |
| Execução prolongada | O mesmo canvas ficou ativo durante 60 s, em 60 observações a cada segundo. A amostra seguinte no desktop mediu 66,7 ms de mediana e 83,4 ms de P90. |
| Sem WebGL | O Chromium remoto não disponibilizou WebGL. O Canvas 2D passou em uso normal e com a indisponibilidade forçada. |
| Shaders | A fonte GLSL foi compilada, ligada e renderizada via Mesa/llvmpipe em EGL, solicitando GLES 2 e 3. Foram verificadas a variação do núcleo, da cauda e do campo estelar em quadros distintos. A gravação GLSL de seis segundos tem 180 quadros. |
| Desenvolvimento | 510 testes passaram, incluindo os limites de resolução e persistência das partículas. TypeScript e build do Worker passaram. |

A tabela compara 150 intervalos de `requestAnimationFrame` no Chromium remoto. O protótipo usou o fallback 2D. As métricas capturam a cadência da página, incluindo composição e agendamento do ambiente remoto.

| Viewport | v0.64 SVG, mediana / P90 | Protótipo Canvas 2D, mediana / P90 |
| --- | ---: | ---: |
| Desktop 1240 × 826 | 66,7 / 116,6 ms | 66,6 / 83,3 ms |
| Móvel emulado 390 × 844 | 66,7 / 116,6 ms | 66,7 / 99,9 ms |

A v0.64 registrou cerca de 50 ms de mediana numa sessão anterior. Foi medida de novo na sessão do protótipo para reduzir a influência dessa variação. A execução EGL confirma a arte gerada pelos shaders. Tempo de GPU no navegador, perda real de contexto WebGL e hardware móvel físico seguem pendentes de verificação.

## Arquivos

| Arquivo | Responsabilidade |
| --- | --- |
| `app/comet-environment.tsx`, `app/comet-environment.css` | Montagem, camadas, aparência e ciclo de vida. |
| `lib/comet-frame.ts`, `lib/comet-shaders.ts` | Enquadramento, densidade, sementes e GLSL. |
| `lib/comet-webgl.ts`, `lib/comet-canvas.ts` | Caminho OGL e fallback 2D. |
| `app/page.tsx`, `app/layout.tsx` | Integração da cena de fundo e estilos. |
| `package.json`, `pnpm-lock.yaml` | Dependência OGL fixada em 1.0.11. |
| `tests/comet-environment.test.mjs`, `tests/orbital-two-workflows.test.mjs` | Limites do renderizador e fluxo na biblioteca. |

## Como avaliar

A prévia HTML portátil inclui a camada nova, a interface da biblioteca e três PDFs de demonstração num arquivo com código e estilos embutidos. O Chromium validou o arquivo servido na prévia local. Para reproduzir a integração no repositório, selecione a branch `dev/poc-cometa-procedural`, entre em `aplicacao/v0.40`, instale com `pnpm install --frozen-lockfile`, rode `pnpm dev` e abra `/#pdfs` na URL impressa pelo servidor. O documento portátil e as capturas são materiais de avaliação.

Antes da integração definitiva, vale testar o arquivo portátil com aceleração gráfica no desktop e em um celular físico. Esse teste permite ajustar contraste, intensidade da cauda e limite de resolução com temperatura e consumo reais. A aprovação da composição precede o versionamento e a publicação normal do projeto.
