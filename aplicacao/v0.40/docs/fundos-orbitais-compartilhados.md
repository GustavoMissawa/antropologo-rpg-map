# Fundos orbitais compartilhados na v0.71

PDFs, Agenda, Sistemas e Fichas usam o `OrbitalBackdrop` da Home Orbital. As quatro áreas mantêm as mesmas 290 estrelas procedurais e a mesma composição de nebulosas na visita. Quando o sorteio da Home resulta em céu aberto, os ambientes internos usam uma nebulosa filamentar estável gerada pelo mesmo algoritmo. Em telas estreitas, o campo inteiro é redistribuído sem achatar os pontos de luz.

A composição ocupa um plano independente, atrás do cometa, dos corpos celestes, da decoração de dados e dos painéis. O mapa planetário conserva suas duas camadas de paralaxe. A Biblioteca de PDFs conserva o cometa e seu campo estelar em movimento. No editor de Fichas, o plano opaco e o pontilhado do modo livre cedem lugar ao céu, enquanto a grade de edição e os painéis mantêm seu desenho. O interruptor de nebulosas, a paleta e a preferência de movimento reduzido continuam aplicáveis.

O fundo tem o mesmo enquadramento no quadro inicial de retorno. Sua opacidade acompanha o fim do percurso de ida e o início do retorno, com a mesma curva que revela o ambiente de destino no mapa. A cintilação fica suspensa durante as viagens. A geração de material usa o worker e o cache nas duas resoluções existentes, sem um novo loop de renderização.

## Verificação

- Comparados os fundos da v0.70 com a v0.71 no navegador. Revisão em desktop e 390 px, com temas claro e escuro, nos quatro módulos, incluindo catálogo e mapa de Sistemas e biblioteca e editor de Fichas.
- Conferidos a viagem ao AB10 e o retorno, a ida e volta dos PDFs, o foco em um planeta com luas e a criação de uma ficha de teste com um bloco. Movimento reduzido, histórico e falha de contexto gráfico também cobertos pela suíte de integração.
- 532 testes da aplicação, 11 do atlas, TypeScript, verificação da versão e builds de produção. Os testes da aplicação rodam em dois lotes para manter o relatório completo e encerrar os processos do executor após as asserções.
- Chrome remoto usou Canvas 2D. Nos PDFs, em 180 quadros em repouso, mediana e P90 de 16,7 ms nas duas larguras. Máximo de 33,4 ms em 390 px e 50 ms em 1280 px. A medição inclui o agendamento de quadros do navegador. As dimensões medidas de uma nebulosa foram 192 × 144 e 288 × 216, respectivamente.
- Compilação dos shaders da Home e renderização do núcleo e das partículas do cometa em Mesa/EGL por software. Os programas gráficos permaneceram idênticos aos da v0.70. GPU física indisponível no ambiente de validação.
