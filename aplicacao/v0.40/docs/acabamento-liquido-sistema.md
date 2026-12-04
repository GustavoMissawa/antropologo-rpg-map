# Acabamento líquido no Mapa Planetário

O mel usa dois pontos com amortecimentos diferentes, um à frente e outro na esteira. A nebulosa acompanha a direção do gesto e recupera a posição em até 1,35 s. A água nos blocos Seu conjunto e Ficha-modelo usa frentes radiais com refração e reflexo que se dissipam em até 390 ms. A intensidade da água cai progressivamente junto aos contornos dos blocos. Os blocos são transparentes em repouso.

O mapa de deslocamento em baixa resolução é aplicado ao buffer existente de nebulosas, no shader WebGL2 ou por reamostragem no Canvas 2D. O índice é excluído do campo e estrelas, órbitas, controles e câmera seguem suas renderizações originais. O efeito agenda quadros durante o gesto e até a dissipação, respeita movimento reduzido, alto contraste e transparência reduzida, e usa eventos passivos no toque.

A primeira entrega é uma prévia gravada do aplicativo, sem publicação no site oficial.
