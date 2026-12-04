# Acabamento líquido no Mapa Planetário

O mel usa dois pontos com amortecimentos diferentes, um à frente e outro na esteira. A nebulosa acompanha a direção do gesto e recupera a posição em até 1,35 s. O mapa e a faixa superior compartilham um único campo de deformação. A esteira atravessa continuamente os dois blocos, Seu conjunto e Ficha-modelo, que ficam transparentes em repouso.

O mapa de deslocamento em baixa resolução é aplicado ao buffer existente de nebulosas, no shader WebGL2 ou por reamostragem no Canvas 2D. O índice é excluído do campo e estrelas, órbitas, controles e câmera seguem suas renderizações originais. O efeito agenda quadros durante o gesto e até a dissipação, respeita movimento reduzido, alto contraste e transparência reduzida, e usa eventos passivos no toque.

O gesto contínuo, a recuperação após a pausa, os botões da faixa, os dois temas, o toque e a rolagem a 390 px fazem parte da verificação no Chromium.
