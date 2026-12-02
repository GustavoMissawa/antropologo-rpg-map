# Galáxia 3D nos ambientes internos da v0.72

PDFs, Agenda, Sistemas e Fichas usam `createGalaxyRenderer`, `galacticGeometry` e a semente da Home. As nebulosas antigas só aparecem se os dois contextos gráficos estiverem indisponíveis. O mapa projeta o núcleo da galáxia fora da área de leitura, preservando a estrela do sistema.

WebGL2 pausa com a aba oculta, fora da área visível, durante a viagem ou com movimento reduzido. Canvas 2D projeta a mesma geometria 3D sob demanda, com o cometa livre para manter seu próprio movimento. A troca de contexto repinta mesmo com a animação pausada, e o redimensionamento agrupa as atualizações no próximo quadro.

A prévia foi comparada com a Home no Chrome em desktop e 390 px, em claro e escuro. Foram conferidas as viagens de ida e volta e a separação entre fundo, cometa, mapa e editor. Em 180 quadros com a Biblioteca estável em 390 px, o Canvas da galáxia não precisou repintar. O código WebGL2 também foi executado via Mesa/EGL e liberou todos os recursos monitorados. A validação em GPU física ficou pendente.
