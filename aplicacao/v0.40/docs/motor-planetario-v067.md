# Motor planetário procedural · v0.67

A v0.66 publicada no ChatGPT Sites, publicação 140 e fonte `420ad247`, foi reconciliada com a branch GitHub `dev/v0.66-destino-orbital`, commit `adf662e`. Os 504 arquivos da aplicação, incluindo modos e objetos Git, coincidiam. O checkout Sites contém também 91 arquivos auxiliares. A atualização usa a branch `dev/v0.67-motor-planetario`, sobre essas duas bases.

## Técnicas adaptadas do laboratório v3

| Referência do laboratório | Adaptação no ANTROPOLOGO |
| --- | --- |
| Perfis de massa, dimensão, temperatura e emissão | Os nove arquétipos já existentes controlam tanto a aparência quanto os parâmetros físicos. O mesmo ID continua sorteando o mesmo tipo de centro e o mesmo eixo visual. |
| Fluxo, temperatura de equilíbrio e linha de gelo | O fluxo e a linha de gelo influenciam a formação e os materiais quando há um modelo térmico definido. Pulsares, magnetares e buracos negros usam regras próprias e deixam o fluxo, a linha de gelo e o equilíbrio térmico sem estimativa. |
| Órbitas keplerianas e projeção logarítmica | Geração de semieixos em escala geométrica, períodos físicos aproximados e elipses discretas. A projeção mantém a distribuição de trilhas do mapa para preservar a legibilidade. |
| Domínio de luas e lacunas favoráveis a cinturões | Cada subseção continua sendo uma lua. O intervalo estimado considera Roche e Hill, quando há espaço. Cinturões exigem uma folga física e visual, levando em conta também os capítulos que ficaram fora do limite de renderização. |
| Materiais criados por funções de ruído | O ruído coerente é amostrado em múltiplas escalas ao longo do disco projetado. Isocontornos fechados compõem as superfícies no SVG existente. Nenhum modelo, textura, shader ou código de terceiros foi incorporado. |

## Heurísticas físicas

As faixas abaixo são parâmetros representativos do gerador. A frequência de sorteio e a escala de desenho dos centros são escolhas artísticas. Pesos e sementes do catálogo central foram mantidos.

| Centro | Massa (M☉) | Raio de referência | Temperatura do perfil (K) | Emissão usada |
| --- | ---: | ---: | ---: | --- |
| Estrela amarela | 0,84–1,17 | 0,85–1,22 R☉ | 5.200–6.150 | Fotosfera |
| Estrela branco-azulada | 2,2–9,2 | 1,7–5,4 R☉ | 9.200–21.600 | Fotosfera |
| Gigante vermelha | 0,9–2,35 | 25–60 R☉ | 3.150–4.550 | Fotosfera |
| Anã vermelha | 0,105–0,50 | 0,14–0,49 R☉ | 2.500–3.700 | Fotosfera |
| Anã marrom | 0,016–0,071 | 0,082–0,115 R☉ | 820–2.250 | Emissão térmica residual |
| Anã branca | 0,49–1,05 | 0,008–0,016 R☉ | 9.000–34.000 | Emissão térmica residual |
| Pulsar | 1,22–2,05 | ≈ 9,7–13,9 km | 340.000–1.050.000 | Emissão pulsada |
| Magnetar | 1,25–2,10 | ≈ 9,7–13,2 km | 1.200.000–4.800.000 | Atividade magnética |
| Buraco negro | 5–16 | ≈ 15–47 km, raio de Schwarzschild | — | Acreção ilustrativa |

- Para os seis perfis térmicos, o modelo usa luminosidade bolométrica aproximada por `L/L☉ = (R/R☉)² × (T/5772 K)⁴`, fluxo relativo à Terra `S = (L/L☉)/a²` e temperatura de equilíbrio `Tₑq ≈ 278,3 × [S(1 − A)]^(1/4)`. `A` é o albedo. O cálculo usa o semieixo maior como distância de referência e redistribuição uniforme de energia. Temperatura de superfície, atmosfera real e habitabilidade exigem outros dados.
- A linha de gelo `2,7 × √(L/L☉)` UA serve de proxy para aumentar a chance de reter voláteis e formar envoltórios. Para compactos, a classificação usa posição orbital e coeficientes próprios de atividade. A probabilidade também depende da massa, voláteis e geologia da semente, o que permite gigantes quentes. A massa é comprimida suavemente nos extremos até o menor limite entre 3.800 M⊕ e 3,5% da massa do centro. As quatro arquiteturas de massas são preservadas.
- O período físico usa `P² ≈ a³/(M + m)`, em anos, UA e massas solares. A excentricidade planetária fica abaixo de 0,09. As taxas de movimento na tela comprimem os períodos físicos, com limites de velocidade. O centro fica em um dos focos da elipse desenhada. A espessura das trilhas, as fases iniciais, o plano, o raio dos astros e o espaço entre anéis são escolhas de apresentação.
- O raio de Hill é aproximado no periastro. Luas são amostradas entre o maior limite de Roche fluido ou três raios do planeta e o menor limite entre 65 raios ou 40% de Hill, com margem para a excentricidade. Sem intervalo, a lua continua acessível e recebe indicação de órbita esquemática. O modelo de maré é um critério de classificação visual.
- Cinturões recebem preferência por lacunas próximas à linha de gelo quando há modelo térmico. A faixa precisa evitar o percurso físico dos planetas com margem de Hill e as silhuetas projetadas, inclusive anéis. O desenho usa poucos caminhos vetoriais com densidade irregular, de tom quente ou frio.

Essas aproximações descrevem relações de dois corpos e tendências, sem avaliar migração, estabilidade de longo prazo, espectros de alta energia, discos de acreção, blindagem atmosférica ou evolução estelar. Arquétipos raros aparecem nos sistemas de ficção segundo pesos artísticos.

Referências para as relações usadas. [Tipos de estrela, NASA](https://science.nasa.gov/universe/stars/types/) · [Órbitas e leis de Kepler, NASA](https://science.nasa.gov/solar-system/orbits-and-keplers-laws/) · [Luminosidade, insolação e temperatura de equilíbrio, NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/docs/pscp_calc.html) · [Limites de estabilidade de satélites, Domingos et al.](https://academic.oup.com/mnras/article/373/3/1227/1063626).

## Identidade, superfície e integração

- `lib/orbital-system.ts` mantém `orbital-system-1`, as sementes por sistema/capítulo/subseção, os identificadores de rota e o vínculo das subseções profundas ao capítulo raiz. Renomear, reordenar e editar a vizinhança preservam os atributos do corpo pelo seu ID. A nova versão recalcula classes, cores de material e dimensões quando a física muda a classificação. A projeção pode reorganizar trilhas com o conjunto visível.
- `lib/orbital-texture.ts` e `app/orbital-space.tsx` compõem continentes e plataformas oceânicas, dunas, calotas e fissuras, crateras com perspectiva, regiões de magma, nuvens, atmosferas e faixas gasosas com vórtices. Os anéis têm divisões e oclusão pelo globo. Um terminador estilizado recebe a direção aproximada do centro no plano da tela.
- `app/orbital-central-body.tsx` reaproveita halos, feixes, campo magnético e disco de acreção, com granulação revisada e bandas procedurais na anã marrom.
- `lib/orbital-layout.ts` e `app/use-orbital-camera.ts` compartilham a elipse do desenho e do movimento. Na exploração prolongada, podem ocorrer ocultações breves de corpos sobrepostos, com prioridade ao selecionado, ao planeta anfitrião e ao link em foco. Todos os destinos seguem no índice. Nenhum recurso WebGL é necessário no mapa. A geometria é gerada sob demanda, com até 44 combinações no cache, limite de 10 planetas e oito luas na cena e detalhe extra restrito ao corpo em foco e ao anfitrião.
- A entrega preserva a viagem orbital da v0.66, as áreas adjacentes ao mapa, as versões anteriores, o backup `backup/v0.38-alpha` e os vínculos D1/R2. Os dados de teste e as capturas ficam fora do código publicado.

## Validação

No Chromium, foram inspecionados os nove centros, sete materiais, luas, anéis de gelo, cinturões com 61, 68 e 74 fragmentos, sistema vazio e atlas de 120 capítulos e 63 luas. Uma subseção de terceiro nível abriu em órbita do capítulo raiz e manteve leitura pelo link direto e pelo histórico. Conferidos desktop 1240 × 826, 390 × 844 emulado, temas claro e escuro, índice móvel, modo Clássico, viagem Home → AB10, marcador de partida, redução de movimento simulada e pausa fora da viewport com transformação estacionária. O laboratório operou em Canvas 2D no Chromium remoto. O produto usa SVG e a execução em celular físico não foi medida.

A suíte de regressão inclui amostras de 240 sistemas para verificar as classes, a distribuição de gigantes dentro e fora da linha de gelo, o fluxo e os períodos. Também exercita elipses e folgas, subárvores profundas, estabilidade por ID e luas sem espaço no intervalo físico. Os checks de publicação são registrados ao final desta seção.

### Comparação antes e depois

Os tempos de quadro usam 120 intervalos de `requestAnimationFrame` no mesmo Chromium remoto e com os mesmos dados. A sessão apresentou cadência variável em ambas as versões. Os números descrevem o ambiente de prévia, sem estimar a taxa de quadros em hardware físico.

| Cena | v0.66 mediana / p90 | v0.67 mediana / p90 | Elementos SVG v0.66 → v0.67 |
| --- | ---: | ---: | ---: |
| Atlas, desktop 1240 × 826, escuro | 66,7 / 116,6 ms | 66,7 / 116,6 ms | 600 → 568 |
| AB10, 390 × 844, claro | 66,7 / 333,3 ms | 66,7 / 150 ms | 382 → 374 |

Em Node, as medianas a seguir usam 180 amostras intercaladas após aquecimento. Os tempos de superfície são por corpo. A medição fria muda as sementes entre lotes e a medição de reuso pede as mesmas geometrias do lote imediatamente anterior.

| Operação | v0.66 | v0.67 |
| --- | ---: | ---: |
| Geração dos dados do AB10 | 0,0084 ms | 0,0097 ms |
| Geração dos dados do atlas de 183 tópicos | 0,1805 ms | 0,2122 ms |
| Geometria de superfície sem cache | 0,0727 ms | 0,3629 ms |
| Reuso da mesma superfície | 0,0676 ms | 0,0008 ms |
| Geometria em foco, sem cache | 0,0783 ms | 0,5393 ms |

No ensaio de memória em processos Node separados, com coleta de lixo antes e depois, as 18 silhuetas procedurais do atlas somaram 28,5 KiB de dados de caminho na base e 93,9 KiB na atualização. Depois de 288 pedidos de geometrias distintas, o incremento de heap retido sobre o processo aquecido foi de 0,35 MiB na v0.66 e 0,91 MiB na v0.67. O custo extra fica na construção e no cache das superfícies. O heap aproximado do Chromium variou entre recargas e foi descartado como medida comparável do renderizador.

A comparação visual usa as mesmas rotas de foco do AB10, o atlas de 120 capítulos e o AB10 em 390 px. As capturas foram compostas em `Comparativo_Motor_Planetario_v067.jpg` para revisão, fora dos recursos do site.

Os 515 testes passaram. A checagem TypeScript, a versão e o build Vinext foram verificados.
