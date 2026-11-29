# Viagem orbital com ponto de destino · v0.66

A base é a v0.65, publicação 139 do ChatGPT Sites (`9d20736`), reconciliada com o GitHub (`c852ea7`).

## Endereço e projeção

A semente `celestialSeed(bookId, 'home-flight-destination')` gera um ângulo no arco inferior do disco e um raio entre 61% e 80% da escala da arte. A projeção usa a inclinação e o achatamento do disco da Home para produzir coordenadas locais normalizadas. O endereço independe dos capítulos, da ordem dos sistemas, da viewport e das cores da interface.

Na partida, `use-system-approach.ts` mede a arte e preserva a transformação da cena no instante da seleção. O mesmo foco orienta o zoom do disco, o brilho branco e a paralaxe. A translação do disco compensa a escala ao redor do centro da arte e mantém o endereço sobre o eixo da câmera. O arco inferior permite ver o ponto abaixo do cabeçalho no layout móvel.

## Chegada

Na segunda metade da viagem, `use-orbital-camera.ts` posiciona o centro real do mapa no foco do ponto branco. A estrela ou o objeto central procedural ganha visibilidade nessa posição enquanto o brilho inicial e o fundo da Home se dissipam. Planetas, órbitas, rótulos e índice continuam surgindo em sequência. A projeção converge para o enquadramento normal do mapa. O movimento reduzido usa somente uma passagem breve de opacidade.

## Verificação

- Chromium, desktop 1240 × 826 em tema escuro e viewport emulada 390 × 844 em tema claro. O AB10 repetiu o endereço local em ambos os tamanhos (0,55028; 0,76630, arredondado) e o Pulsar de teste apresentou outro endereço (0,48601; 0,75793).
- Nas amostras da sobreposição, os centros do brilho e do astro ficaram a menos de 0,31 pixel CSS. A posição do centro no último quadro amostrado coincidiu com a posição do mapa em repouso nos três percursos completos.
- Pular viagem, Esc, link direto de capítulo, Voltar e Avançar verificados no navegador. O cenário de movimento reduzido foi exercitado com a preferência simulada. A viewport móvel foi emulada em Chromium e não representa medições de desempenho em aparelho físico.
- 504 testes passaram, incluindo a projeção do endereço no disco e a continuidade da trajetória. TypeScript e verificação de versão concluídos.
