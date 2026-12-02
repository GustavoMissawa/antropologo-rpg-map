# Dissipação da cauda do cometa na v0.74

A máscara anterior esmaecia o cometa a partir de 62% da altura e o canvas terminava junto à área da cena. Canvas 2D e WebGL agora desenham a cauda além dessa área com uma dissipação suave nas bordas inferior e esquerda. O orçamento de pixels considera a área expandida. A câmera mantém as coordenadas originais do núcleo e o campo estelar conserva o desvanecimento vertical.

A comparação em Chromium (Canvas 2D) cobriu desktop, 390 px, janelas baixas, temas claro e escuro e as viagens de ida e volta. Os shaders foram comparados em Mesa/EGL por software. A suíte passou com 535 testes, incluindo o enquadramento e a recuperação de contexto gráfico.
