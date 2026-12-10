/**
 * Gera content/perguntas.json (uso único / regenerar do zero).
 * Depois de gerado, o JSON é a fonte oficial: professores podem editar à vontade.
 * ATENÇÃO: rodar de novo SOBRESCREVE o arquivo.
 *   npx tsx scripts/gerar-perguntas.ts
 */
import { writeFileSync } from 'node:fs';
import { mulberry32, shuffle, validarBanco, type Materia, type Nivel, type Question } from '../shared/src/index';

const rng = mulberry32(2026);
type Bruta = [string, string[]]; // enunciado, [correta, ...erradas]
const saida: Question[] = [];
const cont: Record<string, number> = {};

function add(materia: Materia, nivel: Nivel, [enunciado, alts]: Bruta) {
  const chave = `${materia.slice(0, 3)}-${nivel[0]}`;
  cont[chave] = (cont[chave] ?? 0) + 1;
  const certa = alts[0];
  const embaralhadas = shuffle(rng, [...alts]);
  saida.push({ id: `${chave}-${String(cont[chave]).padStart(3, '0')}`, materia, nivel, enunciado, alternativas: embaralhadas, correta: embaralhadas.indexOf(certa) });
}

// ---------- Matemática (gerada) ----------
const ri = (a: number, b: number) => a + Math.floor(rng() * (b - a + 1));
function erradas(certo: number, n = 3, passo = 0): string[] {
  const s = new Set<number>();
  while (s.size < n) {
    const d = passo ? passo * ri(1, 3) * (rng() < 0.5 ? -1 : 1) : ri(1, 5) * (rng() < 0.5 ? -1 : 1);
    const v = certo + d;
    if (v !== certo && v >= 0) s.add(v);
  }
  return [...s].map(String);
}
const vistos = new Set<string>();
function addMat(nivel: Nivel, enun: string, certo: number | string, errs: string[]) {
  const unicas = [...new Set(errs)].filter(e => e !== String(certo)).slice(0, 3);
  if (vistos.has(enun) || unicas.length < 2) return false;
  vistos.add(enun);
  add('matematica', nivel, [enun, [String(certo), ...unicas]]);
  return true;
}
let n = 0;
while (n < 8) { const a = ri(3, 9), b = ri(3, 9); if (addMat('facil', `Quanto é ${a} × ${b}?`, a * b, erradas(a * b, 3, a))) n++; }
n = 0;
while (n < 4) { const b = ri(2, 9), r = ri(2, 9); if (addMat('facil', `Quanto é ${b * r} ÷ ${b}?`, r, erradas(r))) n++; }
n = 0;
while (n < 4) { const a = ri(120, 480), b = ri(35, 260); if (addMat('facil', `Quanto é ${a} + ${b}?`, a + b, erradas(a + b, 3, 10))) n++; }
n = 0;
while (n < 4) { const a = ri(300, 900), b = ri(45, 280); if (addMat('facil', `Quanto é ${a} − ${b}?`, a - b, erradas(a - b, 3, 10))) n++; }
add('matematica', 'facil', ['Qual fração representa a METADE de uma pizza?', ['1/2', '1/3', '1/4', '2/3']]);
add('matematica', 'facil', ['Quantos minutos tem 1 hora?', ['60', '100', '30', '24']]);
add('matematica', 'facil', ['Qual é o dobro de 45?', ['90', '80', '95', '85']]);
add('matematica', 'facil', ['Um triângulo tem quantos lados?', ['3', '4', '5', '6']]);

n = 0;
while (n < 6) { const p = [10, 20, 25, 50, 75][ri(0, 4)], v = ri(2, 12) * 20; if (addMat('medio', `Quanto é ${p}% de ${v}?`, (p * v) / 100, erradas((p * v) / 100, 3, 5))) n++; }
n = 0;
while (n < 6) { const a = ri(2, 9), b = ri(2, 9), c = ri(2, 9); if (addMat('medio', `Quanto é ${a} + ${b} × ${c}?`, a + b * c, [String((a + b) * c), ...erradas(a + b * c, 2)])) n++; }
n = 0;
while (n < 4) { const a = ri(12, 99), b = ri(11, 19); if (addMat('medio', `Quanto é ${a} × ${b}?`, a * b, erradas(a * b, 3, 10))) n++; }
add('matematica', 'medio', ['Qual fração é equivalente a 2/4?', ['1/2', '2/3', '1/4', '4/2']]);
add('matematica', 'medio', ['Quanto é 0,5 + 0,25?', ['0,75', '0,30', '0,525', '0,7']]);
add('matematica', 'medio', ['Qual é o MMC de 4 e 6?', ['12', '24', '10', '2']]);
add('matematica', 'medio', ['Quantos graus tem um ângulo reto?', ['90°', '180°', '45°', '360°']]);
add('matematica', 'medio', ['Qual é a área de um quadrado de lado 7 cm?', ['49 cm²', '28 cm²', '14 cm²', '56 cm²']]);

n = 0;
while (n < 8) { const x = ri(-5, 12), a = ri(2, 7), b = ri(1, 15) * (rng() < 0.4 ? -1 : 1); const c = a * x + b; const sb = b >= 0 ? `+ ${b}` : `− ${-b}`; if (addMat('dificil', `Resolva: ${a}x ${sb} = ${c}. Quanto vale x?`, x, [String(x + 1), String(x - 2), String(x + 3)])) n++; }
n = 0;
while (n < 5) { const b = ri(2, 5), e = ri(2, 4); if (addMat('dificil', `Quanto é ${b}${['', '', '²', '³', '⁴'][e]}?`, b ** e, [String(b * e), ...erradas(b ** e, 2, 2)])) n++; }
add('matematica', 'dificil', ['Quanto é √144?', ['12', '14', '72', '11']]);
add('matematica', 'dificil', ['Quanto é (−3) × (−4)?', ['12', '−12', '−7', '7']]);
add('matematica', 'dificil', ['Quanto é 2³ × 2²?', ['32', '64', '16', '10']]);
add('matematica', 'dificil', ['A soma dos ângulos internos de um triângulo é:', ['180°', '360°', '90°', '270°']]);
add('matematica', 'dificil', ['Um produto de R$ 80 teve 25% de desconto. Quanto custa agora?', ['R$ 60', 'R$ 55', 'R$ 65', 'R$ 75']]);
add('matematica', 'dificil', ['Qual é o valor de x em x/3 = 9?', ['27', '3', '12', '6']]);
add('matematica', 'dificil', ['Quanto é 10⁰?', ['1', '0', '10', '100']]);

// ---------- Português ----------
const port: Record<Nivel, Bruta[]> = {
  facil: [
    ['Qual palavra está escrita corretamente?', ['Exceção', 'Esceção', 'Excessão', 'Eceção']],
    ['Qual palavra está escrita corretamente?', ['Cachorro', 'Caxorro', 'Cachoro', 'Caxoro']],
    ['Qual palavra está escrita corretamente?', ['Pássaro', 'Páçaro', 'Pásaro', 'Pássero']],
    ['Qual é o plural de "pão"?', ['Pães', 'Pãos', 'Pãoes', 'Pões']],
    ['Qual é o plural de "animal"?', ['Animais', 'Animals', 'Animales', 'Animaus']],
    ['Qual é o antônimo (contrário) de "alegre"?', ['Triste', 'Feliz', 'Contente', 'Animado']],
    ['Qual é o sinônimo de "bonito"?', ['Belo', 'Feio', 'Grande', 'Rápido']],
    ['Quantas sílabas tem a palavra "borboleta"?', ['4', '3', '5', '2']],
    ['Qual destas palavras é um substantivo próprio?', ['Brasil', 'cidade', 'mesa', 'cachorro']],
    ['Qual é o feminino de "ator"?', ['Atriz', 'Atora', 'Atoa', 'Atrice']],
    ['Que sinal usamos no fim de uma pergunta?', ['?', '!', '.', ',']],
    ['Qual palavra tem acento agudo?', ['Café', 'Avô', 'Mesa', 'Pão']],
  ],
  medio: [
    ['Na frase "O gato preto dormiu", qual palavra é um adjetivo?', ['preto', 'gato', 'dormiu', 'O']],
    ['Na frase "Ana correu rapidamente", "rapidamente" é um:', ['Advérbio', 'Adjetivo', 'Verbo', 'Substantivo']],
    ['Qual é o verbo na frase "Os alunos estudaram muito"?', ['estudaram', 'alunos', 'muito', 'Os']],
    ['Qual palavra é proparoxítona?', ['Lâmpada', 'Café', 'Caneta', 'Jacaré']],
    ['Qual destas frases está correta?', ['Faz dois anos que me mudei.', 'Fazem dois anos que me mudei.', 'Fazem dois ano que me mudei.', 'Faz dois ano que me mudei.']],
    ['"Mas" na frase "Estudei, mas não passei" indica:', ['Oposição', 'Adição', 'Conclusão', 'Tempo']],
    ['Qual é o coletivo de "lobos"?', ['Alcateia', 'Cardume', 'Enxame', 'Rebanho']],
    ['Qual é o coletivo de "abelhas"?', ['Enxame', 'Alcateia', 'Matilha', 'Manada']],
    ['Em "Nós cantamos", o verbo está em qual pessoa?', ['1ª pessoa do plural', '3ª pessoa do plural', '1ª pessoa do singular', '2ª pessoa do plural']],
    ['Qual palavra deve ser escrita com "ç"?', ['Açúcar', 'Çapato', 'Çebola', 'Çinema']],
    ['Qual é o grau aumentativo de "casa"?', ['Casarão', 'Casinha', 'Casebre', 'Casota']],
    ['"Por que" separado e sem acento é usado em:', ['Perguntas', 'Respostas', 'Fim de frase', 'Substantivo']],
  ],
  dificil: [
    ['Na frase "Os meninos jogaram bola", qual é o sujeito?', ['Os meninos', 'jogaram', 'bola', 'jogaram bola']],
    ['Na frase "Choveu muito ontem", o sujeito é:', ['Inexistente (oração sem sujeito)', 'muito', 'ontem', 'Oculto']],
    ['Em "Maria comprou flores", "flores" é:', ['Objeto direto', 'Objeto indireto', 'Sujeito', 'Adjunto adverbial']],
    ['Em "Gosto de chocolate", "de chocolate" é:', ['Objeto indireto', 'Objeto direto', 'Sujeito', 'Predicativo']],
    ['"Ele estava cansado": "cansado" é um:', ['Predicativo do sujeito', 'Objeto direto', 'Adjunto adnominal', 'Aposto']],
    ['Qual frase usa a crase corretamente?', ['Vou à escola.', 'Vou à pé.', 'Comecei à estudar.', 'Falei à ele.']],
    ['Qual figura de linguagem há em "Ela é uma flor"?', ['Metáfora', 'Hipérbole', 'Onomatopeia', 'Ironia']],
    ['"Morri de rir" é um exemplo de:', ['Hipérbole', 'Metáfora', 'Eufemismo', 'Pleonasmo']],
    ['"Subir para cima" é um exemplo de:', ['Pleonasmo', 'Metáfora', 'Antítese', 'Hipérbole']],
    ['Qual é o tempo verbal de "eu cantarei"?', ['Futuro do presente', 'Pretérito perfeito', 'Presente', 'Futuro do pretérito']],
    ['Qual é a conjunção que indica conclusão?', ['Portanto', 'Porém', 'Embora', 'Quando']],
    ['Qual destas palavras é um pronome relativo?', ['que (em "o livro que li")', 'muito', 'ontem', 'para']],
  ],
};

// ---------- Ciências ----------
const cien: Record<Nivel, Bruta[]> = {
  facil: [
    ['Qual planeta é conhecido como Planeta Vermelho?', ['Marte', 'Júpiter', 'Vênus', 'Saturno']],
    ['Qual é o maior planeta do Sistema Solar?', ['Júpiter', 'Saturno', 'Terra', 'Netuno']],
    ['Qual é a estrela mais próxima da Terra?', ['O Sol', 'A Lua', 'Marte', 'Polaris']],
    ['O que as plantas precisam para fazer fotossíntese?', ['Luz do sol', 'Escuridão', 'Areia', 'Fogo']],
    ['Qual animal é um mamífero?', ['Baleia', 'Tubarão', 'Sapo', 'Galinha']],
    ['Quantas patas tem um inseto?', ['6', '8', '4', '10']],
    ['A água ferve a quantos graus Celsius (ao nível do mar)?', ['100 °C', '50 °C', '0 °C', '200 °C']],
    ['O gelo é a água no estado:', ['Sólido', 'Líquido', 'Gasoso', 'Plasma']],
    ['Qual órgão bombeia o sangue pelo corpo?', ['Coração', 'Pulmão', 'Estômago', 'Cérebro']],
    ['Que gás respiramos para viver?', ['Oxigênio', 'Gás carbônico', 'Hélio', 'Nitrogênio']],
    ['A Lua gira em volta de qual astro?', ['Da Terra', 'Do Sol', 'De Marte', 'De Júpiter']],
    ['Animais que comem só plantas são chamados de:', ['Herbívoros', 'Carnívoros', 'Onívoros', 'Insetívoros']],
  ],
  medio: [
    ['Qual é o maior órgão do corpo humano?', ['A pele', 'O fígado', 'O coração', 'O intestino']],
    ['Qual órgão é responsável pela respiração?', ['Pulmões', 'Rins', 'Fígado', 'Estômago']],
    ['Quantos ossos tem, aproximadamente, um adulto?', ['206', '100', '350', '52']],
    ['Os rins servem principalmente para:', ['Filtrar o sangue', 'Bombear o sangue', 'Digerir comida', 'Pensar']],
    ['Qual é a camada da Terra onde vivemos?', ['Crosta', 'Manto', 'Núcleo', 'Magma']],
    ['O que é um ser vivo decompositor?', ['Fungo', 'Leão', 'Árvore', 'Pedra']],
    ['A passagem do estado líquido para o gasoso se chama:', ['Evaporação', 'Fusão', 'Solidificação', 'Condensação']],
    ['As vacinas ajudam o corpo a:', ['Criar defesas contra doenças', 'Crescer mais rápido', 'Digerir comida', 'Enxergar melhor']],
    ['Qual vitamina o corpo produz com a luz do sol?', ['Vitamina D', 'Vitamina C', 'Vitamina A', 'Vitamina K']],
    ['Qual é o satélite natural da Terra?', ['Lua', 'Sol', 'Vênus', 'Estrela Dalva']],
    ['A unidade básica dos seres vivos é a:', ['Célula', 'Molécula', 'Pedra', 'Folha']],
    ['O movimento da Terra em volta de si mesma causa:', ['Dia e noite', 'As estações do ano', 'As marés', 'Os terremotos']],
  ],
  dificil: [
    ['Qual é o símbolo químico da água?', ['H₂O', 'CO₂', 'O₂', 'NaCl']],
    ['Qual é o símbolo químico do ouro?', ['Au', 'Ag', 'Go', 'Or']],
    ['O sal de cozinha tem a fórmula:', ['NaCl', 'H₂O', 'CO₂', 'KCl']],
    ['A menor partícula de um elemento químico é o:', ['Átomo', 'Célula', 'Tecido', 'Órgão']],
    ['Partícula do átomo com carga negativa:', ['Elétron', 'Próton', 'Nêutron', 'Fóton']],
    ['A organela responsável pela respiração celular é a:', ['Mitocôndria', 'Ribossomo', 'Núcleo', 'Parede celular']],
    ['Onde fica guardado o DNA na célula animal?', ['No núcleo', 'Na membrana', 'No citoplasma apenas', 'Nos ribossomos']],
    ['A unidade de medida de força no SI é o:', ['Newton', 'Joule', 'Watt', 'Metro']],
    ['A velocidade média é calculada por:', ['Distância ÷ tempo', 'Tempo ÷ distância', 'Distância × tempo', 'Massa × tempo']],
    ['Qual gás as plantas absorvem na fotossíntese?', ['Gás carbônico (CO₂)', 'Oxigênio (O₂)', 'Hélio', 'Hidrogênio']],
    ['Uma mistura de água e óleo é:', ['Heterogênea', 'Homogênea', 'Uma substância pura', 'Um elemento']],
    ['Qual é o pH de uma substância neutra?', ['7', '0', '14', '1']],
  ],
};

// ---------- Geografia e História ----------
const geo: Record<Nivel, Bruta[]> = {
  facil: [
    ['Qual é a capital do Brasil?', ['Brasília', 'Rio de Janeiro', 'São Paulo', 'Salvador']],
    ['Qual é a capital da Bahia?', ['Salvador', 'Recife', 'Fortaleza', 'Aracaju']],
    ['Qual é a capital de Minas Gerais?', ['Belo Horizonte', 'Uberlândia', 'Ouro Preto', 'Vitória']],
    ['Qual é a capital do Amazonas?', ['Manaus', 'Belém', 'Porto Velho', 'Boa Vista']],
    ['Qual é a capital do Rio Grande do Sul?', ['Porto Alegre', 'Florianópolis', 'Curitiba', 'Pelotas']],
    ['Quantas regiões tem o Brasil?', ['5', '4', '6', '27']],
    ['Qual é o maior rio do Brasil em volume de água?', ['Rio Amazonas', 'Rio São Francisco', 'Rio Tietê', 'Rio Paraná']],
    ['Em que continente fica o Brasil?', ['América do Sul', 'Europa', 'África', 'América do Norte']],
    ['O Sol nasce em qual direção?', ['Leste', 'Oeste', 'Norte', 'Sul']],
    ['Quem chegou ao Brasil em 1500 com uma frota portuguesa?', ['Pedro Álvares Cabral', 'Cristóvão Colombo', 'Dom Pedro I', 'Tiradentes']],
    ['Qual é o maior oceano do planeta?', ['Pacífico', 'Atlântico', 'Índico', 'Ártico']],
    ['Qual é a maior floresta tropical do mundo?', ['Amazônia', 'Mata Atlântica', 'Floresta Negra', 'Caatinga']],
  ],
  medio: [
    ['Em que ano foi proclamada a Independência do Brasil?', ['1822', '1500', '1889', '1888']],
    ['Quem proclamou a Independência do Brasil?', ['Dom Pedro I', 'Dom Pedro II', 'Tiradentes', 'Princesa Isabel']],
    ['Qual lei aboliu a escravidão no Brasil em 1888?', ['Lei Áurea', 'Lei do Ventre Livre', 'Lei dos Sexagenários', 'Constituição']],
    ['Em que ano foi proclamada a República no Brasil?', ['1889', '1822', '1500', '1930']],
    ['Qual é o maior país do mundo em área?', ['Rússia', 'Canadá', 'China', 'Brasil']],
    ['Qual é o bioma típico do sertão nordestino?', ['Caatinga', 'Pampa', 'Pantanal', 'Amazônia']],
    ['Qual linha imaginária divide a Terra em Norte e Sul?', ['Linha do Equador', 'Meridiano de Greenwich', 'Trópico de Capricórnio', 'Círculo Polar']],
    ['Qual é a capital da Argentina?', ['Buenos Aires', 'Santiago', 'Montevidéu', 'Lima']],
    ['Qual civilização construiu as pirâmides de Gizé?', ['Egípcia', 'Romana', 'Grega', 'Asteca']],
    ['Os Jogos Olímpicos surgiram em qual civilização antiga?', ['Grécia', 'Egito', 'China', 'Roma']],
    ['Qual é o maior bioma de áreas alagadas do Brasil?', ['Pantanal', 'Cerrado', 'Pampa', 'Caatinga']],
    ['O instrumento que indica os pontos cardeais é a:', ['Bússola', 'Régua', 'Lupa', 'Balança']],
  ],
  dificil: [
    ['A Revolução Francesa começou em:', ['1789', '1500', '1822', '1914']],
    ['A Primeira Guerra Mundial começou em:', ['1914', '1939', '1889', '1945']],
    ['Quem foi o primeiro presidente do Brasil?', ['Deodoro da Fonseca', 'Getúlio Vargas', 'Floriano Peixoto', 'Juscelino Kubitschek']],
    ['Brasília foi inaugurada em qual ano?', ['1960', '1950', '1889', '1922']],
    ['Qual é o país mais populoso da América do Sul?', ['Brasil', 'Argentina', 'Colômbia', 'Peru']],
    ['O Trópico de Capricórnio passa por qual estado brasileiro?', ['São Paulo', 'Bahia', 'Amazonas', 'Pernambuco']],
    ['A Revolução Industrial começou em qual país?', ['Inglaterra', 'Estados Unidos', 'Brasil', 'Japão']],
    ['O Muro de Berlim caiu em:', ['1989', '1945', '1961', '2001']],
    ['Qual é a capital do Japão?', ['Tóquio', 'Pequim', 'Seul', 'Kyoto']],
    ['Qual rio atravessa o Egito?', ['Nilo', 'Amazonas', 'Danúbio', 'Ganges']],
    ['A Inconfidência Mineira teve como líder mais famoso:', ['Tiradentes', 'Zumbi', 'Dom Pedro II', 'Anita Garibaldi']],
    ['Zumbi foi líder de qual quilombo?', ['Palmares', 'Canudos', 'Ouro Preto', 'Quilombo do Leblon']],
  ],
};

// ---------- Inglês ----------
const ing: Record<Nivel, Bruta[]> = {
  facil: [
    ['Como se diz "cachorro" em inglês?', ['Dog', 'Cat', 'Bird', 'Fish']],
    ['Como se diz "vermelho" em inglês?', ['Red', 'Blue', 'Green', 'Yellow']],
    ['O que significa "apple"?', ['Maçã', 'Banana', 'Uva', 'Laranja']],
    ['Como se diz "obrigado" em inglês?', ['Thank you', 'Please', 'Sorry', 'Hello']],
    ['Qual é o número "three"?', ['3', '2', '13', '30']],
    ['O que significa "house"?', ['Casa', 'Carro', 'Cavalo', 'Escola']],
    ['Como se diz "azul" em inglês?', ['Blue', 'Black', 'Brown', 'White']],
    ['O que significa "cat"?', ['Gato', 'Cachorro', 'Rato', 'Pato']],
    ['Como se diz "bom dia" em inglês?', ['Good morning', 'Good night', 'Goodbye', 'Good afternoon']],
    ['O que significa "book"?', ['Livro', 'Bola', 'Caderno', 'Lápis']],
    ['Como se diz "sol" em inglês?', ['Sun', 'Moon', 'Star', 'Sky']],
    ['O que significa "big"?', ['Grande', 'Pequeno', 'Rápido', 'Bonito']],
  ],
  medio: [
    ['Complete: "She ___ a student."', ['is', 'are', 'am', 'be']],
    ['Complete: "They ___ playing soccer."', ['are', 'is', 'am', 'be']],
    ['Qual é o plural de "child"?', ['Children', 'Childs', 'Childes', 'Childrens']],
    ['O que significa "Wednesday"?', ['Quarta-feira', 'Segunda-feira', 'Sexta-feira', 'Domingo']],
    ['Como se diz "janeiro" em inglês?', ['January', 'June', 'July', 'February']],
    ['O que significa "kitchen"?', ['Cozinha', 'Quarto', 'Banheiro', 'Sala']],
    ['Complete: "I ___ English every day."', ['study', 'studies', 'studying', 'studied to']],
    ['Qual é o oposto de "hot"?', ['Cold', 'Warm', 'Big', 'Fast']],
    ['O que significa "teacher"?', ['Professor(a)', 'Aluno(a)', 'Médico(a)', 'Motorista']],
    ['Como se pergunta "Quantos anos você tem?"', ['How old are you?', 'How are you?', 'What is your name?', 'Where are you from?']],
    ['O que significa "always"?', ['Sempre', 'Nunca', 'Às vezes', 'Hoje']],
    ['Qual é o plural de "mouse" (animal)?', ['Mice', 'Mouses', 'Mousies', 'Meese']],
  ],
  dificil: [
    ['Qual é o passado de "go"?', ['Went', 'Goed', 'Gone', 'Goes']],
    ['Qual é o passado de "eat"?', ['Ate', 'Eated', 'Eaten', 'Eats']],
    ['Complete: "Yesterday I ___ to the park."', ['went', 'go', 'goes', 'going']],
    ['Complete: "He ___ watching TV right now."', ['is', 'are', 'was been', 'be']],
    ['Complete: "I have ___ finished my homework."', ['already', 'yet', 'ago', 'since']],
    ['Qual frase está no futuro?', ['I will travel tomorrow.', 'I traveled yesterday.', 'I travel every day.', 'I am traveling now.']],
    ['Complete: "She is ___ than her brother." (alta)', ['taller', 'more tall', 'tallest', 'tall']],
    ['O que significa "although"?', ['Embora', 'Porque', 'Então', 'Depois']],
    ['Complete: "If it rains, I ___ stay home."', ['will', 'would have', 'am', 'did']],
    ['Qual é o particípio de "write"?', ['Written', 'Wrote', 'Writed', 'Writing']],
    ['Complete: "There ___ many books on the table."', ['are', 'is', 'be', 'has']],
    ['"Did you see the movie?" está em qual tempo?', ['Passado simples', 'Presente simples', 'Futuro', 'Presente contínuo']],
  ],
};

for (const [materia, dados] of [['portugues', port], ['ciencias', cien], ['geohist', geo], ['ingles', ing]] as const) {
  for (const nivel of ['facil', 'medio', 'dificil'] as const) for (const b of dados[nivel]) add(materia, nivel, b);
}

validarBanco(saida);
writeFileSync(new URL('../content/perguntas.json', import.meta.url), JSON.stringify(saida, null, 2) + '\n');
console.log(`${saida.length} perguntas geradas`, cont);
