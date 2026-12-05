'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
test('página de vendas mantém checkout, contato e navegação utilizáveis',()=>{
 const dom=new JSDOM(fs.readFileSync('public/venda.html','utf8'),{url:'https://mapado-guardiao.vercel.app/venda'});
 try{
  const d=dom.window.document,links=[...d.querySelectorAll('[data-checkout]')];
  assert.ok(links.length>=3);
  for(const link of links)assert.equal(link.href,'https://pay.kiwify.com.br/vT6ZxZd');
  for(const link of d.querySelectorAll('a[href^="#"]'))assert.ok(d.getElementById(link.getAttribute('href').slice(1)),'Âncora de navegação sem destino.');
  assert.equal(d.querySelector('a[href^="mailto:"]').href,'mailto:contato.energystudio@gmail.com');
  for(const img of d.images)assert.ok(img.src&&!img.src.includes('placeholder')&&(img.alt||(img.getAttribute('alt')===''&&img.getAttribute('aria-hidden')==='true')));
  assert.equal(d.querySelectorAll('.pdf-showcase .showcase-paper').length,3);
  assert.equal(d.querySelector('.showcase-phone .showcase-page').getAttribute('src'),'/previas/pdf-resposta.webp');
  assert.ok(fs.existsSync('public/hero-composition.css'));
  assert.match(d.body.textContent,/8x de R\$ 5,38/);assert.match(d.body.textContent,/R\$ 37,00/);
  assert.match(d.getElementById('recebe').textContent,/PDF individual · 12 páginas/);
  assert.match(d.querySelector('h1').textContent,/Identifique o próximo passo possível.*10 minutos/);
  assert.match(d.querySelector('.hero .lead').textContent,/Eu já sei muita coisa ruim sobre mim/);
  assert.equal(d.querySelectorAll('#por-dentro img').length,7);
  assert.ok([...d.querySelectorAll('img[src^="/previas/"]')].every(img=>img.getAttribute('src').startsWith('/previas/pdf-')));
  assert.ok(!d.querySelector('a[href*="teste=gratis"]'));
  for(const img of d.querySelectorAll('img[src^="/previas/"]'))assert.ok(fs.existsSync('public'+new URL(img.src).pathname));
 }finally{dom.window.close();}
});
