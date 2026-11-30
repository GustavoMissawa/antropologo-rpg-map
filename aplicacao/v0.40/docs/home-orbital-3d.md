# Home Orbital 3D

A prévia foi implementada em `dev/home-orbital-3d` sobre a v0.67, publicação 141. O código de aplicação da publicação `dec81c3` foi conferido com o do GitHub em `304aea2`. A comparação encontrou 505 arquivos com conteúdo e modo equivalentes. O backup `backup/v0.38-alpha` foi localizado no GitHub. A versão de produção segue com a v0.67 até a aprovação visual.

## Galáxia e viagem

- A semente do disco da Home gera um núcleo, quatro braços logarítmicos, agrupamentos de gás e poeira, estrelas vinculadas aos agrupamentos e um halo estelar distante. As mesmas coordenadas servem para todos os tamanhos de tela. A semente da composição acompanha o ciclo de vida já usado pela Home.
- Cada formação tem posição e profundidade, inclinação, tamanho, cor e densidade próprios. O WebGL2 combina ruído coerente em várias frequências com o contorno das partículas. O Canvas gera as amostras de brilho e gás em tempo de execução. A configuração de nebulosas controla o gás interestelar.
- `systemDestination(bookId)` conserva a semente e as coordenadas relativas do arco inferior da v0.66. O raio projetado passa pelo ponto de seleção e intercepta o plano inclinado do disco. A posição no mundo independe da tela e permanece conectada ao disco.
- A câmera faz uma aproximação exponencial de 42.000× em escala de apresentação. Quatro regiões menores por destino, com intervalos sobrepostos, mantêm estruturas próximas visíveis depois que os braços saem do enquadramento. As coordenadas locais são calculadas em relação à origem do destino antes de chegar ao buffer de precisão simples.
- O ponto branco da seleção acompanha a projeção desde a partida. Depois da travessia, uma luz pequena surge a partir de 77,8% e dá lugar à estrela real do mapa v0.67. Planetas, trilhas e nomes tornam-se visíveis conforme aumentam de escala. A última câmera usa o centro medido no próprio mapa instalado na página.
- A ida dura 14 s em desktop e 12,2 s em telas compactas. O retorno, pelo logo ou por Início com a visão geral visível, percorre a mesma curva em 9,7 s ou 7,8 s. Ele parte de uma cópia visual inerte da projeção atual. Em foco, leitura, editor ou com o mapa fora da tela, a volta usa a rota direta. As luas continuam acessíveis ao focar o planeta no mapa.
- Links diretos e histórico entram imediatamente no destino. Esc e Pular viagem entregam a rota ativa. Com movimento reduzido, a ida usa a passagem breve de 180 ms e o retorno usa a rota direta.

A POC 03 serviu de referência para a perspectiva, a aproximação logarítmica e a passagem entre volumes de estrelas e gás. A integração preserva o disco inclinado, o D20, os controles e os corpos reais da aplicação. As distâncias são de apresentação e os volumes são compostos por partículas projetadas em perspectiva.

## Componentes

| Arquivo | Responsabilidade |
| --- | --- |
| `lib/galactic-flight.ts` | Endereço 3D, câmera, trajetória, escala e revelação do mapa |
| `lib/galactic-space.ts` | Geração por semente e limites por nível de detalhe |
| `app/galaxy-renderer.ts`, `app/galaxy-shaders.ts` | WebGL2 instanciado e Canvas 2D com a mesma projeção |
| `app/use-galactic-stage.ts`, `app/use-system-approach.ts` | Ciclo de vida, ida, retorno e sincronização com o mapa |
| `app/page.tsx`, `app/orbital-system.css` | Composição das camadas, acessibilidade e pontos de entrada |
| `app/orbital-art.tsx`, `app/orbital-backdrop.tsx` | Reutilização do relógio do disco e suspensão dos pintores anteriores enquanto a cena 3D está ativa |

A solução usa WebGL2 nativo e Canvas 2D. OGL 1.0.11, sob Unlicense, já integra o cometa. A Home usa um programa com instâncias e buffers próprios, sem dependência ou recurso visual de terceiros adicionado. A cena anterior permanece recuperável no histórico da v0.67.

## Limites e descarte

O desenho usa três níveis de qualidade, DPR de até 1,5 e área de até 1,56 milhão de pixels. O estágio diminui a densidade quando detecta dessincronização repetida. O estágio seleciona regiões por distância e descarta pontos fora do enquadramento. O cache retém duas galáxias e três conjuntos de regiões. A animação da Home e a viagem pausam em segundo plano. Fora da área do disco, o estágio da Home suspende a pintura. Na desmontagem, os buffers, o programa, os observadores e as superfícies são liberados. Em caso de falha do WebGL2 ou perda de contexto, a segunda superfície Canvas assume a projeção corrente. Um contexto restaurado pode retomar o WebGL2.

## Verificação

| Cenário | Resultado |
| --- | --- |
| AB10, desktop escuro | 14,01 s no Chromium remoto, Canvas 2D. O primeiro brilho observado veio aos 11,35 s. Os centros antes e depois da entrega foram ambos `(786,5; 595,07)` px. |
| Pulsar de teste, viewport de 390 px, tema claro | 12,23 s no Canvas 2D. Depois do ajuste de enquadramento móvel, os centros foram ambos `(187,5; 551,45)` px. |
| Retorno e rotas | Retorno visual pela marca a partir da visão geral. Esc, pulo, link direto para Atributos, Voltar/Avançar, modo Clássico e movimento reduzido conferidos. |
| Determinismo e projeção | Testes verificam três IDs, endereço original em duas larguras, paralaxe, precisão da origem local, etapas de chegada e regeneração das sementes. |
| Ciclo gráfico | Testes simulam perda e restauração de contexto, falha de compilação, reutilização do buffer e liberação completa dos recursos. O canvas da viagem é removido na chegada. |
| POC e integração com shaders executados | Nove quadros de cada com OpenGL ES 3 via Mesa/EGL llvmpipe. Os programas compilaram, vincularam e desenharam sem erros GL após ajuste da precisão de `uKind` nos shaders da integração. |

A suíte terminou com 521 testes aprovados. TypeScript, build do projeto e `git diff --check` passaram.

### Desempenho observado

| Rasterização e amostra | Mediana | P95 |
| --- | ---: | ---: |
| POC 03, Mesa/EGL por software, 960 × 628 | 5,94 ms | 12,87 ms |
| Integração, Mesa/EGL por software, 960 × 628 | 1,69 ms | 2,77 ms |
| Integração, Canvas 2D no Chromium remoto, 1285 × 865 | 7,10 ms | 112,10 ms |
| Integração, Canvas 2D no Chromium remoto, 375 × 820 de área útil em viewport de 390 px | 6,90 ms | 44,60 ms |

Os tempos do Mesa incluem sincronização de desenho dos shaders. Os tempos do Canvas vêm de 56 pinturas isoladas por tamanho, com leitura síncrona de pixel. A captura, o navegador e o compositor afetam a cadência observada. As medições não são uma estimativa de FPS em produção. Há picos no Canvas remoto, especialmente em quadros com mais gás. A validação visual de **WebGL2 em navegador com GPU física** segue pendente. O navegador remoto executou Canvas 2D tanto na POC quanto na aplicação.

As capturas acompanham a demonstração portátil, com os dois caminhos de renderização selecionáveis conforme o navegador. A prévia mantém contas e dados de produção fora da sessão de revisão.
