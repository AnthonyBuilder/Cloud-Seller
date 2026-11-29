// Mensagens são planas: { 'area.secao.chave': 'texto com {parametro}' }.
// Plurais: 'chave.one' e 'chave.other', usados com tp('chave', quantidade).
export type Messages = Record<string, string>
