# Polimento da Home Orbital 3D

A prévia aprovada foi recuperada em `955e617` sobre a v0.67, publicação 141 do ChatGPT Sites. A árvore publicada `dec81c3` e a aplicação v0.40 do GitHub em `304aea2` têm os mesmos 505 arquivos de aplicação. A branch de revisão é `dev/home-orbital-polimento`. Produção e versão da aplicação seguem na v0.67 até a autorização de publicação.

## Núcleo e disco

O sombreamento gravitacional agora se espalha pelo plano inclinado em uma penumbra elíptica. A opacidade cai desde a região ocupada pelas faces do dado. Gás e grãos mais distantes são atenuados progressivamente pelo núcleo, enquanto o material frontal permanece visível. As duas primeiras faixas difusas do disco aproximam o brilho do dado. As faces escuras e a luz rente às arestas usam a paleta do tema e a mesma geometria e animação do D20.

## Nebulosas e recursos

O shader anterior calculava cinco amostras de ruído coerente por fragmento de gás. A sobreposição de muitos fragmentos grandes repetia esse trabalho. Agora 12 máscaras procedurais de 48 × 48 são geradas uma vez e compartilhadas entre o atlas R8 de WebGL2 e as imagens internas de Canvas 2D. A posição, inclinação, densidade, dimensão e cor continuam vinculadas à geometria por semente.

Gás interestelar e poeira são projetados em uma superfície separada, a 58%, 48% ou 39% da resolução efetiva limitada por perfil. A composição mantém estrelas e grãos em resolução integral. Em repouso, os dois renderizadores reutilizam a projeção das nebulosas e a atualizam ao mudar o enquadramento, a exposição ou o tema. Durante a viagem, as regiões 3D continuam usando a perspectiva da câmera e sua origem local. A preferência **Nebulosas cósmicas** continua controlando o campo difuso.

O WebGL2 usa uma passagem de composição sem limpeza redundante ou mistura adicional dos pixels. O Canvas 2D compõe a superfície reduzida uma vez por quadro. Os limites de DPR e de pixels valem também em resoluções altas. Os perfis se ajustam às dimensões do palco e a quadros demorados. Texturas e framebuffer são descartados na desmontagem, e a restauração do WebGL2 libera a superfície alternativa.

## Viagens

O trajeto dos sistemas mantém o endereço do arco inferior por ID e a aproximação em escala ilustrativa de 42.000×. A ida tem 8 s nominais e o retorno tem 7,2 s. A estrela continua surgindo pequena no trecho final. O mapa existente assume a mesma projeção de chegada e a escala se estabiliza antes dos últimos quadros.

A Biblioteca é acessada pela opção **PDFs** da navegação superior ou pelo botão **Abrir biblioteca de PDFs** na prévia orbital. A ida tem 4,1 s nominais e a volta tem 3,4 s. A câmera compartilhada usa um endereço próprio e uma aproximação mais curta. O ponto de chegada vem do enquadramento que posiciona o núcleo do cometa nos dois renderizadores. O próprio cenário da Biblioteca ganha escala e visibilidade enquanto a galáxia perde opacidade. O canvas continua montado na passagem. O retorno também conserva esse canvas durante a transição se o cometa estiver visível.

Pular viagem e Esc concluem o percurso ativo. Os controles da Biblioteca ficam inertes até a chegada e o foco segue para o título. Links diretos, Voltar/Avançar, movimento reduzido e o retorno com o cometa fora da vista usam a navegação direta.

## Validação

| Percurso no Chromium remoto | Nominal | Medido |
| --- | ---: | ---: |
| Home → AB10 | 8,00 s | 8,08 s |
| Home → PDFs | 4,10 s | 4,18 s |
| PDFs → Home | 3,40 s | 3,96 s |

O tempo medido vai do início da linha do tempo de animação até a remoção do palco de viagem. O retorno teve latência adicional de agendamento no navegador remoto. A última amostra do mapa e o primeiro quadro interativo do AB10 coincidiram em centro e escala. Navegação pela prévia PDF, retorno pelo Mapa orbital, foco no título, Esc, pulo, link direto e histórico foram conferidos. As capturas cobrem desktop escuro e viewport de 390 px em modo claro. Movimento reduzido foi conferido por preferência simulada no navegador.

A suíte passou com 524 testes. TypeScript, build Vinext e `git diff --check` passaram. A verificação inclui a estabilidade do ponto de chegada, o mesmo cometa durante a ida e a volta, o cache de nebulosas, perda e restauração de contexto e liberação de recursos.

### Comparação do renderer

Tempos de pintura em milissegundos. Cada par usa o mesmo equipamento, semente, resolução e perfil, com nebulosas ativas. As amostras de Canvas 2D incluem leitura síncrona de pixel no Chromium remoto. As de Mesa/EGL via llvmpipe incluem `glFinish` e usam 50 amostras por cenário.

| Caminho | Perfil e cena | Mediana antes → depois | P90 antes → depois | Pinturas acima de 33 ms |
| --- | --- | ---: | ---: | ---: |
| Canvas 2D | 1280 × 800, repouso | 72,00 → 29,00 | 92,80 → 32,40 | 34 → 2 de 34 |
| Canvas 2D | 1280 × 800, passagem | 90,25 → 57,50 | 111,00 → 79,00 | 34 → 34 de 34 |
| Canvas 2D | 390 × 844, econômico claro, repouso | 21,55 → 12,20 | 23,90 → 13,30 | 0 → 0 de 34 |
| Canvas 2D | 390 × 844, econômico claro, passagem | 26,85 → 19,25 | 32,20 → 22,90 | 3 → 0 de 34 |
| GLSL via Mesa/EGL | 1280 × 800, repouso | 101,20 → 14,76 | 106,97 → 19,40 | 50 → 0 de 50 |
| GLSL via Mesa/EGL | 1280 × 800, passagem no perfil alto | 161,12 → 51,55 | 179,24 → 67,99 | 50 → 50 de 50 |
| GLSL via Mesa/EGL | 1280 × 800, passagem no perfil econômico | 74,75 → 24,07 | 95,19 → 30,50 | 50 → 2 de 50 |
| GLSL via Mesa/EGL | 390 × 844, repouso | 22,10 → 5,66 | 22,97 → 6,52 | 0 → 0 de 50 |
| GLSL via Mesa/EGL | 390 × 844, passagem | 31,07 → 11,98 | 38,64 → 14,96 | 22 → 0 de 50 |

- **Custo aproximado das nebulosas.** Diferença de mediana com e sem o campo no desktop em repouso. Canvas 2D passou de 47,90 ms para 1,70 ms. Mesa/EGL passou de 89,03 ms para 3,52 ms. Em movimento, os valores do teste fixo foram 56,15 → 21,15 ms em Canvas e 133,03 → 30,44 ms em Mesa/EGL.
- **Carregamento e memória.** A primeira pintura isolada de desktop passou de 160,2 para 122,8 ms no Canvas e de 181,50 para 147,35 ms em Mesa/EGL. A alocação explícita de textura aumentou aproximadamente 1,34 MiB em 1280 × 800. Os buffers medidos ficaram em 401,7 KiB. O teste de descarte registrou zero recursos rastreados ativos. Tempos de rede e memória total do navegador ficam fora dessas medições.
- **Limitações.** O perfil alto em passagem ainda teve quadros longos por software em desktop. Os tempos representam rasterização isolada e dependem do equipamento. O Chromium remoto exercitou o fallback Canvas 2D. Os shaders foram verificados em OpenGL ES 3 via Mesa/EGL em dois temas, perfis e sementes. A validação visual em um navegador WebGL2 com GPU física segue pendente.

Os arquivos `app/galaxy-renderer.ts`, `app/galaxy-shaders.ts`, `lib/galactic-gas.ts` e `lib/galactic-space.ts` concentram a otimização e o núcleo. `lib/galactic-flight.ts`, `app/use-system-approach.ts` e `app/use-galactic-stage.ts` compartilham os percursos. `app/page.tsx` e `app/comet-environment.tsx` conectam a passagem à Biblioteca, mantendo o renderer do cometa.
