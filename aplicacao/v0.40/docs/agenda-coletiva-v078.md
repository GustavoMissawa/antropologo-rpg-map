# Agenda coletiva v0.78

Cada conta de teste tem uma chave de calendário independente do @. A migração D1 `0003_agenda_coletiva.sql` cria grupos, vínculos, disponibilidade por dia e meia hora, e o registro da troca da política de expiração. A primeira execução converte apenas contas e sessões ainda válidas. Sair revoga apenas o cookie atual. O servidor recusa sessões expiradas no primeiro instante do novo dia em America/Sao_Paulo. O Worker tem limpeza agendada, com chaves estrangeiras em cascata para eventos, grupos, convites, vínculos e disponibilidade.

O convite é rotativo e seu código aparece apenas ao proprietário que o gera. A API coletiva exige vínculo com o grupo e devolve somente os @s, estados por meia hora e sugestões. A disponibilidade começa desconhecida. Sessões individuais, inclusive recorrentes e sobrepostas, marcam blocos como ocupados. As sugestões começam com duas horas contínuas e priorizam blocos preferenciais. O limite é de 20 grupos por conta e 16 participantes por grupo.

A suíte cobre concorrência, privacidade, recorrências e a virada do dia em tempo simulado. Antes do deploy, confirme a execução agendada no ambiente hospedado, pois a validade dos cookies é verificada no servidor mesmo se o agendamento de limpeza estiver indisponível. A migração apenas adiciona tabelas e índices, e a versão anterior pode ser republicada pelo histórico do Sites.
