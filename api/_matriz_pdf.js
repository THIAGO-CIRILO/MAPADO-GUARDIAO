'use strict';
// PDF da Matriz do Guardião no mesmo visual do Mapa: A4 retrato, bege,
// laranja queimado e marrom, letra grande, páginas cheias.
// Recebe as páginas já montadas por _matriz.js e desenha exatamente
// uma página do PDF para cada página da leitura (15 ou 20).
const PDFDocument = require('pdfkit');
const path = require('node:path');

const C = {
  ink: '#3A2C26', dark: '#2C1A17', accent: '#A35330', burnt: '#C34D1B',
  muted: '#625045', sand: '#F0E4D6', light: '#FBF8F2', border: '#DDCEC0',
  paper: '#FFFCF7', white: '#FFFFFF', beige: '#F7F1E9'
};
const W = 595.28, H = 841.89, M = 42, CW = W - 2 * M;
const plain = v => String(v == null ? '' : v).split(/\n\s*\n/).map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n\n');

function renderMatrizPdf({ paginas, nome, versao }) {
  const total = paginas.length;
  const titulo = versao === 'completa' ? 'Matriz do Guardião Completa' : 'Matriz do Guardião';
  const doc = new PDFDocument({
    autoFirstPage: false, bufferPages: true, margin: 0,
    info: { Title: titulo + ' · ' + plain(nome), Author: 'Thiago Cervi' }
  });
  doc.registerFont('regular', path.join(__dirname, '../assets/fonts/Figtree-Regular.ttf'));
  doc.registerFont('bold', path.join(__dirname, '../assets/fonts/Figtree-Bold.ttf'));
  doc.registerFont('serif', path.join(__dirname, '../assets/fonts/InstrumentSerif-Regular.ttf'));
  const chunks = [];
  const done = new Promise((resolve, reject) => {
    doc.on('data', x => chunks.push(x));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const height = (t, w, s, f) => doc.font(f).fontSize(s).heightOfString(t, { width: w, lineGap: 2.5 });
  const text = (t, x, y, w, s, f, c, align = 'left') =>
    doc.font(f).fontSize(s).fillColor(c).text(t, x, y, { width: w, lineGap: 2.5, align });
  const rect = (x, y, w, h, fill, stroke, r = 6) => {
    const shape = r ? doc.roundedRect(x, y, w, h, r) : doc.rect(x, y, w, h);
    return stroke ? shape.lineWidth(.7).fillAndStroke(fill, stroke) : shape.fill(fill);
  };

  // Mede a página inteira numa escala e escolhe a maior que caiba:
  // letra grande sempre que possível, sem estourar a página.
  function medir(pagina, escala) {
    const itens = [];
    let y = pagina.capa ? 74 : 58;
    const add = (valor, tamanho, fonte, cor, gap = 0, x = M, w = CW) => {
      if (!plain(valor)) return;
      y += gap * escala;
      const s = tamanho * escala, top = y;
      itens.push(() => text(plain(valor), x, top, w, s, fonte, cor));
      y += height(plain(valor), w, s, fonte);
    };
    const card = (label, corpo, x, w) => {
      const pad = 14 * escala, usable = w - 2 * pad;
      let cy = pad;
      const linhas = [];
      if (plain(label)) {
        linhas.push([plain(label).toUpperCase(), 9 * escala, 'bold', C.accent, cy]);
        cy += height(plain(label).toUpperCase(), usable, 9 * escala, 'bold') + 5 * escala;
      }
      linhas.push([plain(corpo), 12 * escala, 'regular', C.ink, cy]);
      cy += height(plain(corpo), usable, 12 * escala, 'regular');
      const h = cy + pad;
      const top = card.top;
      itens.push(() => {
        rect(x, top, w, h, C.light, C.border, 7);
        rect(x + 1.5, top + 8 * escala, 3, h - 16 * escala, C.burnt, null, 1.5);
        for (const [t, s, f, c, dy] of linhas) text(t, x + pad, top + dy, usable, s, f, c);
      });
      return h;
    };

    add(pagina.secao, 9.5, 'bold', C.accent);
    add(pagina.titulo, pagina.capa ? 42 : 33, 'serif', C.dark, 8);
    add(pagina.intro, 12.5, 'regular', C.muted, 8);
    y += 16 * escala;

    const blocos = pagina.blocos || [];
    const destaque = blocos.find(b => b.destaque);
    const demais = blocos.filter(b => b !== destaque);
    if (destaque) { card.top = y; y += card(destaque.label, destaque.texto, M, CW) + 12 * escala; }
    if (pagina.colunas === 2) {
      const gap = 12 * escala, w = (CW - gap) / 2;
      for (let i = 0; i < demais.length; i += 2) {
        const par = demais.slice(i, i + 2);
        const alturas = par.map((b, j) => {
          const c = card; c.top = y;
          // mede sem desenhar: usa a mesma conta do card
          const pad = 14 * escala, usable = w - 2 * pad;
          let h = pad;
          if (plain(b.label)) h += height(plain(b.label).toUpperCase(), usable, 9 * escala, 'bold') + 5 * escala;
          h += height(plain(b.texto), usable, 12 * escala, 'regular') + pad;
          return h;
        });
        const h = Math.max(...alturas);
        par.forEach((b, j) => { card.top = y; card(b.label, b.texto, M + j * (w + gap), w); });
        y += h + 12 * escala;
      }
    } else {
      for (const b of demais) {
        card.top = y;
        y += card(b.label, b.texto, M, CW) + 12 * escala;
      }
    }

    if (pagina.tabela && pagina.tabela.linhas && pagina.tabela.linhas.length) {
      const colunas = pagina.tabela.colunas || [];
      const n = Math.max(colunas.length, ...pagina.tabela.linhas.map(l => l.length));
      const w = CW / n, pad = 9 * escala;
      const linha = (celulas, fonte, cor, fundo) => {
        const s = 10.5 * escala;
        const h = Math.max(...celulas.map(c => height(plain(c), w - 2 * pad, s, fonte))) + 2 * pad;
        const top = y;
        itens.push(() => {
          rect(M, top, CW, h, fundo, C.border, 4);
          celulas.forEach((c, i) => text(plain(c), M + i * w + pad, top + pad, w - 2 * pad, s, fonte, cor));
        });
        y += h + 4 * escala;
      };
      if (colunas.length) linha(colunas.map(c => String(c).toUpperCase()), 'bold', C.white, C.accent);
      pagina.tabela.linhas.forEach((l, i) => linha(l, 'regular', C.ink, i % 2 ? C.sand : C.light));
      y += 8 * escala;
    }

    if (pagina.meses && pagina.meses.length) {
      const gap = 12 * escala, w = (CW - gap) / 2;
      for (let i = 0; i < pagina.meses.length; i += 2) {
        const par = pagina.meses.slice(i, i + 2);
        const alturas = par.map(mes => {
          const pad = 13 * escala, usable = w - 2 * pad;
          let h = pad + height(plain(mes.periodo).toUpperCase(), usable, 9 * escala, 'bold') + 4 * escala
            + height(plain(mes.titulo), usable, 17 * escala, 'serif') + 6 * escala;
          for (const [rotulo, valor] of [['FOCO', mes.foco], ['O QUE FAZER', mes.fazer], ['UM CUIDADO', mes.cuidado]]) {
            h += height(rotulo, usable, 8.5 * escala, 'bold') + 2 * escala
              + height(plain(valor), usable, 11 * escala, 'regular') + 7 * escala;
          }
          return h + pad;
        });
        const h = Math.max(...alturas), top = y;
        par.forEach((mes, j) => {
          const x = M + j * (w + gap), pad = 13 * escala, usable = w - 2 * pad;
          itens.push(() => {
            rect(x, top, w, h, C.light, C.border, 7);
            rect(x + 1.5, top + 8 * escala, 3, h - 16 * escala, C.burnt, null, 1.5);
            let cy = top + pad;
            text(plain(mes.periodo).toUpperCase(), x + pad, cy, usable, 9 * escala, 'bold', C.accent);
            cy += height(plain(mes.periodo).toUpperCase(), usable, 9 * escala, 'bold') + 4 * escala;
            text(plain(mes.titulo), x + pad, cy, usable, 17 * escala, 'serif', C.dark);
            cy += height(plain(mes.titulo), usable, 17 * escala, 'serif') + 6 * escala;
            for (const [rotulo, valor] of [['FOCO', mes.foco], ['O QUE FAZER', mes.fazer], ['UM CUIDADO', mes.cuidado]]) {
              text(rotulo, x + pad, cy, usable, 8.5 * escala, 'bold', C.accent);
              cy += height(rotulo, usable, 8.5 * escala, 'bold') + 2 * escala;
              text(plain(valor), x + pad, cy, usable, 11 * escala, 'regular', C.ink);
              cy += height(plain(valor), usable, 11 * escala, 'regular') + 7 * escala;
            }
          });
        });
        y += h + 12 * escala;
      }
    }

    if (pagina.nota) add(pagina.nota, 11.5, 'regular', C.muted, 6);
    return { itens, fim: y };
  }

  paginas.forEach((pagina, i) => {
    doc.addPage({ size: 'A4', margin: 0 });
    doc.outline.addItem(pagina.titulo || ('Página ' + (i + 1)));
    rect(0, 0, W, H, C.beige, null, 0);
    rect(0, 0, W, 7, C.burnt, null, 0);
    if (pagina.capa) rect(0, H - 120, W, 120, C.dark, null, 0);

    let escala = 1.12, medida = medir(pagina, escala);
    while (medida.fim > (pagina.capa ? H - 150 : H - 78) && escala > 0.62) {
      escala -= 0.04;
      medida = medir(pagina, escala);
    }
    for (const desenhar of medida.itens) desenhar();

    const rodape = pagina.capa ? H - 92 : H - 52;
    const corRodape = pagina.capa ? C.sand : C.muted;
    text(titulo.toUpperCase() + ' · THIAGO CERVI', M, rodape, CW - 90, 8.5, 'bold', corRodape);
    text((i + 1) + ' / ' + total, W - M - 70, rodape, 70, 9, 'bold', corRodape, 'right');
    if (pagina.capa && nome) {
      text('SUA LEITURA · ' + plain(nome).toUpperCase(), M, H - 116, CW, 10, 'bold', C.white);
    }
  });

  if (doc.bufferedPageRange().count !== total) throw new Error('A paginação do PDF da Matriz excedeu a leitura.');
  doc.end();
  return done;
}

module.exports = { renderMatrizPdf };
