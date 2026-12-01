# Chegada ao cometa

A revisão parte da v0.68, publicação 142 no ChatGPT Sites, e do commit
`f330766` no GitHub. As bases foram comparadas antes da alteração. A direção
visual segue `ANTROPOLOGO_Chegada_Cometa_Original_Preview.html` e as curvas
propostas em `ANTROPOLOGO_Cometa_Integracao_Real_v068.zip`.

## Integração

- O zoom e a paralaxe continuam usando `galacticCamera` e os mesmos
  renderizadores. O foco segue a projeção do destino da viagem, desde o disco
  de acreção até a posição da cabeça do cometa no layout da biblioteca.
- O marcador já usado na viagem recebe um brilho branco-azulado e um rastro
  cuja direção acompanha a tangente projetada da trajetória. O efeito entra
  após 40% da viagem e se dissipa entre 79% e 91%.
- Entre 66% e 87%, o próprio `CometEnvironment` aparece progressivamente no
  foco. A escala cresce de 12% a 100%. Brilho, rastro e cometa usam o quadro
  efetivamente desenhado pela câmera, inclusive se a cadência cair. A
  transformação é removida ao terminar a viagem no enquadramento original.
- A ida aprovada mantém o tempo nominal de 4,1 s. A viagem ao AB10 segue
  independente. Biblioteca, núcleo, coma e poeira mantêm seus renderizadores.

## Validação da prévia

- Chromium em desktop e em viewport de 390 px, temas claro e escuro. A
  referência HTML foi conferida na fase de revelação. A aplicação conservou o
  enquadramento real do site e mostrou o deslocamento da luz junto à paralaxe.
- No teste instrumentado em 390 px, claro, a luz percorreu 41 px nas amostras
  visíveis. Os centros do marcador e do núcleo ficaram a menos de 0,01 px em
  todos os quadros amostrados. O mesmo elemento canvas continuou montado e os
  controles da Biblioteca foram liberados no quadro final, em escala 1.
- Foram conferidos o retorno à Home, Esc, Pular viagem e a viagem completa ao
  AB10, sem o rastro exclusivo dos PDFs. A proteção existente de movimento
  reduzido continua sendo aplicada.
- O Chromium remoto selecionou os caminhos Canvas. Visualização acelerada
  por GPU física fica pendente. Não foi usado o tempo da sessão remota para
  afirmar uma duração medida no equipamento do usuário.
- Suíte completa de 528 testes, TypeScript e build de produção. A
  publicação 142 é a base ativa. Esta branch é destinada à avaliação visual.

## Retorno à Home Orbital

A volta percorre os mesmos valores de progresso de 1 a 0 em 3,4 s nominais.
O enquadramento inicial é fixado nas posições em tela do cometa e dos
controles da Biblioteca. As dimensões são copiadas para objetos de estilo
com propriedades próprias, preservando a escala 1 no primeiro quadro e o
mesmo canvas até a saída. Se o usuário retorna à Home antes de concluir a
ida, a navegação segue diretamente e evita capturar um enquadramento parcial.

O brilho, a escala do cometa e a câmera usam a mesma amostra de progresso.
A orientação do rastro permanece a mesma no ponto correspondente da
trajetória, por isso a cauda não gira quando a câmera inverte a direção.
A opacidade da galáxia e dos controles avança junto do quadro desenhado.
Após o brilho distante sumir, o D20 e a Home reassumem o enquadramento de
repouso. A luz de partida da ida permanece exclusiva da ida aos PDFs.

A regressão no teste de integração percorre a troca de camadas, confere
posição, escala, opacidade e orientação do rastro contra a projeção 3D e
verifica Esc, Pular viagem, Voltar/Avançar e movimento reduzido. O Chromium
em Canvas 2D foi conferido em desktop e em 390 px, claro e escuro. Na
amostra móvel o alinhamento entre núcleo e brilho ficou abaixo de 0,01 px
e o canvas continuou montado. Ao completar a volta, D20 e disco ocuparam
as coordenadas da Home de partida no desktop. O browser remoto não
disponibilizou WebGL2 para a checagem visual desta revisão.
