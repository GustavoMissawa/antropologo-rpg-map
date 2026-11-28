# Cometa procedural na Biblioteca de PDFs · v0.65

## Reconciliação

A publicação ativa no início era a 138, versão v0.64. Os 493 arquivos de `aplicacao/v0.40` no commit GitHub `d8dd815bad1b4c9c24c803a85809b2d8aaaf690b` conferiam com a fonte Sites `fb94cadcea63f2ee83cdd3076335979d5d883ade`. Os 501 arquivos da prova aprovada no GitHub, commit `f7ede27a41f0808c58a25b4da76d6a06842952bb`, conferiam com o checkout Sites em `6b67d4aeff810c31fb4cab08c64a8927146e204c`. A prova descende da publicação 138. A branch `dev/v0.65-cometa-procedural` parte desse trabalho e conserva a v0.38 de recuperação na referência anterior.

O cometa procedural passa a ocupar a biblioteca Orbital no projeto original. A implementação SVG e os parâmetros de paralaxe da v0.64 permanecem disponíveis no código e no histórico. A biblioteca Clássica continua renderizando o catálogo HTML. Os PDFs temporários, as capturas e as gravações usados nos ensaios ficaram fora da fonte e do pacote de implantação. A configuração de hospedagem, seus vínculos D1/R2 e as rotas da plataforma seguem a base publicada.

## Polimento sobre o protótipo

| Parte | Ajuste |
| --- | --- |
| Núcleo | Silhueta irregular e diâmetro pequeno dentro do enquadramento aprovado. A variação do relevo altera a normal usada pela luz. Veios minerais, granulação e manchas discretas de gelo recebem albedo e reflexos próprios. Duas fontes emitem vapor curto nas bordas. |
| Coma e cauda | As larguras crescem ao longo de dois fluxos. Dobras e redemoinhos deslocados pelo tempo modulam a densidade. A emissão fria acompanha o eixo principal e a poeira quente abre um leque mais curvo. A transição de opacidade passa da coma à nuvem e se dilui na área dos documentos. |
| Profundidade | Distância, velocidade e nascimento das partículas são comuns aos dois renderizadores. A projeção amplia e ilumina pontos ao se aproximarem. O contorno da área e o ciclo de vida desvanecem o ponto antes de sua reaparição. Os rastros mais próximos são curtos. |
| Interface | O fundo inicia junto ao cabeçalho e faz uma passagem gradual até os resultados, com a mesma estrutura de controles. Um pouco mais de cobertura sob os filtros mantém a leitura confortável. Em telas estreitas, o enquadramento adapta a inclinação à proporção. A cauda no modo claro usa opacidade menor. |
| Canvas 2D | As superfícies calculadas em memória usam relevo, luz, gelo e o campo em perspectiva equivalentes aos do shader. Nuvens de opacidade variada substituem os traços contínuos do protótipo. O núcleo fica estável entre as atualizações do cache de tamanho e a cauda continua animada. |

OGL permanece em 1.0.11. WebGL compõe os pontos e a camada GLSL em duas chamadas de desenho. A intensidade do relevo e dos jatos foi resolvida na região já desenhada, com as mesmas sementes e os tetos de 289 pontos no desktop e 136 no móvel. A escala mantém os quatro degraus, com até 610 mil pixels no desktop, 250 mil no móvel e DPR de até 1,35. O Canvas limita os desenhos a aproximadamente 30 por segundo e reaproveita as superfícies estáticas.

## Ciclo de vida

A montagem aguarda a área estar visível e ignora a inicialização assíncrona depois da desmontagem. A simulação suspende o relógio fora da viewport e em segundo plano. Movimento reduzido preserva a composição estática. A mudança de tema redesenha a cena sem recriar o renderizador.

Uma falha na criação, no redimensionamento ou no desenho WebGL transfere a cena para um canvas novo. A perda de contexto usa a mesma transição e mantém a fase orbital. Ao sair da biblioteca, os programas, shaders e buffers do contexto ativo são descartados. As dimensões das superfícies 2D são liberadas junto ao canvas principal. Quando os contextos gráficos estão indisponíveis, a composição usa o fundo CSS. O código de liberação remove observadores e escutas e cancela o único loop de animação.

## Validação

| Verificação | Resultado |
| --- | --- |
| Layout no Chromium | 1240 × 826 em escuro e 390 × 844 em claro. Conferidos a hierarquia, o enquadramento, o fim do fundo e a ausência de rolagem horizontal na largura móvel. |
| Biblioteca | Estados vazio e com PDF temporário. Adição, busca, categorias, prévia, remoção e leitura dos bytes do link de download. A camada visual deixa o ponteiro passar. |
| Navegação | Três ciclos saindo para Início, Agenda e Ficha e retornando a PDFs. Cada volta montou um único canvas. Alternar para Clássico e voltar ao Orbital preservou os controles. |
| Acessibilidade | Pausa e retomada ao sair da viewport e ao emular aba oculta. Em movimento reduzido emulado, duas capturas da região da cena tiveram os mesmos pixels. |
| WebGL | O Chromium remoto recusou contextos de teste WebGL 1 e 2. Os shaders finais foram compilados, ligados e renderizados em Mesa/llvmpipe via EGL nos contextos pedidos como GLES 2 e GLES 3. Foi feita inspeção visual em desktop escuro e móvel claro. |
| Perda de contexto | O teste usa OGL com um contexto simulado, conta programas, shaders, buffers e arrays de vértices e verifica as liberações nas remontagens. Uma perda promoveu um único Canvas 2D. A simulação de indisponibilidade dos dois contextos preservou a busca e a adição do PDF. |
| Verificações locais | 512 testes automatizados aprovados, TypeScript, checagem de versão, diff e build do Worker. |

O WebGL com aceleração por GPU física e a perda de contexto num driver físico ficam sem medição. A gravação GLSL foi produzida com renderização por software. A gravação do Chromium mostra o Canvas 2D da aplicação. A reprodução em largura móvel foi emulada no navegador remoto.

### Desempenho comparativo

As medições usaram 150 intervalos de `requestAnimationFrame` por combinação no Chromium remoto, nas mesmas larguras e no tema escuro. Os números incluem composição e agendamento do navegador remoto. São medidas de cadência da página com o renderizador disponível nessa sessão.

| Viewport | v0.64 SVG, mediana / P90 | Protótipo Canvas 2D, mediana / P90 | v0.65 Canvas 2D, mediana / P90 |
| --- | ---: | ---: | ---: |
| Desktop 1240 × 826 | 66,6 / 100,0 ms | 66,7 / 116,6 ms | 66,7 / 83,4 ms |
| Móvel 390 × 844 | 66,7 / 100,1 ms | 66,7 / 100,0 ms | 66,6 / 100,0 ms |

Os três casos preservaram mediana semelhante. Na amostra desktop, a v0.65 apresentou P90 menor. A versão v0.64 desenhava 100 elementos no contêiner da cena. O protótipo e a v0.65 usaram um canvas visível. A v0.65 se estabilizou no menor degrau de resolução nessa sessão.

## Arquivos

- `app/comet-environment.tsx` e `app/comet-environment.css` controlam a composição e o ciclo de vida.
- `lib/comet-frame.ts` define enquadramento, distribuição, sementes e partilha os parâmetros entre os renderizadores.
- `lib/comet-shaders.ts`, `lib/comet-webgl.ts` e `lib/comet-canvas.ts` implementam a cena e o descarte de recursos.
- `tests/comet-context.test.mjs` cobre degradação e remontagem pelo ponto de entrada da biblioteca.
- `package.json` registra a versão v0.65.

A direção dos efeitos aproveitou as referências de [gelo exposto observado pela ESA](https://www.esa.int/Science_Exploration/Space_Science/Rosetta/Exposed_water_ice_detected_on_comet_s_surface) e de [gás, poeira e caudas na NASA](https://science.nasa.gov/solar-system/10-things-whats-that-space-rock/). A liberação de contexto segue as [boas práticas WebGL](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices) e o mecanismo de teste documentado em [WEBGL_lose_context](https://developer.mozilla.org/en-US/docs/Web/API/WEBGL_lose_context).
