# Acabamento líquido no Mapa Planetário

O mel usa dois pontos com amortecimentos diferentes, um à frente e outro na esteira. A nebulosa acompanha a direção do gesto e recupera a posição em até 1,35 s. A água nos blocos Seu conjunto e Ficha-modelo usa frentes radiais com refração e reflexo que se dissipam em até 390 ms. A intensidade da água cai progressivamente junto aos contornos dos blocos. Os blocos são transparentes em repouso.

Um mapa de deslocamento de baixa resolução é aplicado à camada do céu, com o índice excluído do campo. O filtro funciona sobre o céu já renderizado, sem outro renderizador ou alteração da câmera. O efeito agenda quadros durante o gesto e até a dissipação, respeita movimento reduzido, alto contraste e transparência reduzida, e usa eventos passivos no toque.

A primeira entrega é uma prévia gravada do aplicativo, sem publicação no site oficial.
