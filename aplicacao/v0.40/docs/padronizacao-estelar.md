# Padronização estelar na v0.70

A v0.70 reutiliza a paleta, o ajuste de contraste para o tema claro, a distribuição de brilho e o perfil de luz pontual da Home Orbital. O módulo `lib/stellar-light.ts` fornece os valores para SVG, Canvas e GLSL. Quatro sementes geraram buffers idênticos aos da v0.69 na Home, incluindo as regiões de destino.

## Sistema Planetário

As duas camadas retêm suas sementes, os 124 e 46 pontos e o deslocamento original da câmera. Os pontos são agrupados por tom, tamanho e fase em trajetos SVG. No AB10, 32 trajetos representam as 170 estrelas. Parte da camada próxima cintila discretamente durante a exploração e o foco, seguindo o estado de movimento do mapa e a preferência do sistema operacional.

## Biblioteca de PDFs

O campo de estrelas conserva as três profundidades, as sementes, o sentido de movimento e o orçamento de partículas. O Canvas reutiliza os carimbos de 16 × 16 pixels da Home. As duas profundidades mais distantes usam apenas a luz pontual no shader, e a próxima mantém um rastro discreto. O núcleo, a coma, a cauda e a poeira conservam o desenho e o movimento existentes. A perda de contexto transfere o cenário a um único Canvas 2D e libera os recursos próprios de cada visita.

## Validação

- 531 testes da plataforma, TypeScript e checagem da versão. 11 testes do mapa estático na raiz do repositório.
- Navegador em desktop e em uma viewport de 390 px, com os dois temas. Foram verificados foco e luas do AB10, a transição aos sistemas, o retorno à Home e a chegada e o retorno do cometa. Os testes de integração cobrem também movimento reduzido, histórico, pulo, perda de contexto e reaproveitamento dos carimbos.
- Chrome remoto em Canvas 2D. Compilação, vinculação e renderização dos shaders em Mesa/EGL com llvmpipe nos dois temas. GPU física indisponível.
- Comparação Canvas no mesmo Chrome, 240 amostras por tamanho, mesmo relógio, tamanho e perfil gráfico. Inclui o desenho completo do cometa e a leitura de um pixel para concluir a rasterização.

| Canvas | v0.69, mediana / P90 | v0.70, mediana / P90 |
| --- | --- | --- |
| 1280 × 650 | 2,5 / 3,6 ms | 2,6 / 3,6 ms |
| 390 × 510 | 1,1 / 1,6 ms | 1,2 / 1,4 ms |

Em Mesa com um só thread e quadro de 896 × 455, mediana e P90 foram 8,80 e 9,99 ms na v0.69 e 8,57 e 9,65 ms na v0.70. O ensaio executa os dois passes do cometa e sincroniza cada quadro. Mede o renderizador por software local, sem estimar desempenho em GPU física.
