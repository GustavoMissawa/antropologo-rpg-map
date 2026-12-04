# Sopro na nebulosa do Mapa Planetário

O gesto empurra o gás à frente e abre uma clareira larga atrás. A intensidade é fixa e depende do contato com a densidade do gás existente. Um único campo produz tanto o transporte longitudinal quanto a abertura transversal. A densidade local acompanha a expansão e a compressão desse mesmo gás.

O campo é composto sobre a deformação anterior em uma malha de até 168 × 128 células. WebGL2 e Canvas 2D amostram o buffer original de nebulosas. O retorno move as coordenadas de volta com taxa de 0,1375/s, um quarto dos 0,55/s da prévia rápida, e continua durante outros gestos. O campo deixa de renderizar quando chega à posição neutra. Desligar as nebulosas, sair da vista orbital ou ativar movimento reduzido encerra o efeito. Os eventos de toque continuam passivos.
