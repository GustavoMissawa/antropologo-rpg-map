# Continuidade cinematográfica na v0.73

Home, viagens e destinos usam a mesma superfície da galáxia. A ida conserva a projeção e o quadro final no destino. A volta começa nesse mesmo quadro e recupera gradualmente a lente da trajetória original. O fundo usa as regiões procedurais do destino, com um volume adicional para a escala do mapa planetário. A câmera do mapa e o enquadramento do cometa seguem seus percursos originais. Agenda e Ficha recebem apenas um ajuste de enquadramento de 420 ms, dispensado com movimento reduzido.

- 534 testes automatizados, incluindo projeção dos retornos, compartilhamento da superfície, movimento reduzido e recuperação de contexto gráfico.
- Chromium com Canvas 2D em desktop e a 390 px, com os temas claro e escuro. A comparação dos quadros da chegada coincidiu nos dois percursos. Em 390 px, a captura imediatamente anterior a cada retorno também coincidiu com o primeiro quadro do retorno. Agenda e Ficha abriram diretamente. Escape e Pular viagem concluíram o percurso do AB10.
- O caminho WebGL passou pelos testes de contexto e pelo replay dos shaders em Mesa/EGL (llvmpipe). A fluidez em GPU física depende de validação em hardware compatível.
