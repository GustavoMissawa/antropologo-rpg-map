# Acabamento viscoso no Mapa Planetário

Cada gesto transporta a nebulosa na direção do cursor. Depois de uma inércia curta e amortecida, o campo guarda a nova distribuição. O próximo gesto parte desse estado. O mapa e os dois blocos superiores compartilham o mesmo campo, que é descartado ao sair da vista orbital ou ao desligar as nebulosas.

O campo compõe cada deslocamento sobre a transformação anterior em uma malha de até 168 × 128 células. A amostragem usa o buffer de gás original, sem acumular perdas de nitidez. O movimento afeta apenas o gás no shader WebGL2 e no Canvas 2D. Fora do gesto e de sua inércia, não há cálculo contínuo. O toque usa eventos passivos e o efeito respeita movimento reduzido, alto contraste e transparência reduzida.
