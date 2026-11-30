# Sincronia da conexão da Home Orbital na v0.68

A revisão aprovada da Home Orbital 3D é a base desta entrega. A conexão ainda
usava a fase negativa do Canvas legado, que anima separadamente as faixas
texturizadas, mesmo quando a cena mostrava o disco volumétrico. A ponta SVG
agora é calculada no plano inclinado do disco e projetada pela câmera da Home.
A linha e o marcador usam a mesma origem projetada.

## Rotação e sincronização

Para um raio **r** medido no plano do disco 3D, a velocidade angular permanece
**0,014 + 0,012 / (0,12 + r²)** em radianos por segundo do relógio orbital.
Canvas 2D, GLSL e a conexão compartilham os coeficientes. A rotação positiva
existente é mais rápida nos raios internos e usa a fase contínua do relógio
existente, incluindo o envelope de frenagem e retomada.

A conexão recebe a fase do quadro pintado da galáxia. Quando a fase permanece
igual, o SVG não é reescrito. O mesmo cálculo atende WebGL2 e Canvas 2D da
galáxia. O disco texturizado legado conserva seu cálculo de rotação e atualiza
a conexão no seu próprio quadro se a cena volumétrica estiver indisponível.

A escolha mantém as âncoras e sementes existentes, a ponderação por densidade
e a preferência pelo lado do destino. A distância mínima entre a estrela e o
destino é avaliada em tela. O renderer, o disco e as viagens mantêm suas
configurações e seus tempos.

## Validação

- Chromium em Canvas 2D, desktop e viewport de 390 px, temas claro e escuro.
  Sistemas, Fichas e PDFs foram inspecionados com a conexão ativa. Foi observada
  a mesma coordenada no início do traçado e no centro do marcador, inclusive
  durante frenagem, parada e retomada por teclado.
- O shader e as chamadas do renderer WebGL2 foram reproduzidos em OpenGL ES
  3.2, Mesa/EGL com llvmpipe. Em 24 quadros isolados, com dois raios, a
  diferença máxima entre o centro do grão rasterizado e a origem do SVG foi
  menor que 0,03 pixel. A cena completa também foi desenhada em desktop escuro
  e mobile claro. O Chromium remoto selecionou Canvas 2D, portanto a execução
  WebGL2 no navegador com GPU física continua sem medição.
- Testes de regressão cobrem a rotação e a variação radial do shader, a
  coordenada efetivamente desenhada pelo Canvas 2D, diferentes destinos,
  frenagem, parada e retomada. Suíte completa com 527 testes, TypeScript
  e build de produção concluídos com sucesso.
- Os vínculos D1/R2 e o endereço do projeto são preservados. A publicação 141
  da v0.67 permanece arquivada para rollback.
