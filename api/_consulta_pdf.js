'use strict';
const PDFDocument=require('pdfkit');
const path=require('node:path');
const {paginasPDF}=require('../consulta-modelo.js');
const {draw}=require('../consulta-pdf-layout.js');
async function renderConsulta(map,profile,artes=[]){
 const pages=paginasPDF(map,profile);
 if(artes.length){
  const originais=[...pages];
  const abertura=originais[0];
  for(const arte of artes){
   const situacao=arte.categoria==='situacao';
   const posicao=situacao ? originais.findIndex(pagina=>pagina.table)+1 : Math.min(3,originais.length);
   const seguinte=originais[posicao];
   const indice=seguinte?pages.indexOf(seguinte):pages.length;
   pages.splice(indice,0,{
    title:arte.titulo,section:'ATLAS DO CAMPO GUARDIÃO',nome:abertura.nome,exemplo:abertura.exemplo,
    intro:situacao?'Use a imagem junto com o plano de 72 horas. Veja qual parte se aproxima da situação que você trouxe.':
     'Repare no que essa proteção tenta preservar na situação que você trouxe. Veja o que ainda ajuda e o que já pode mudar.',
    blocks:[],arte:Buffer.from(arte.imagem,'base64'),note:arte.pergunta
   });
  }
  if(abertura.nav)abertura.nav=abertura.nav.map(item=>({...item,page:pages.indexOf(originais[item.page-1])+1}));
 }
 const doc=new PDFDocument({autoFirstPage:false,bufferPages:true,margin:0,info:{Title:'Mapa do Guardião · Leitura completa',Author:'Thiago Cervi'}});
 doc.registerFont('regular',path.join(__dirname,'../assets/fonts/Figtree-Regular.ttf'));
 doc.registerFont('bold',path.join(__dirname,'../assets/fonts/Figtree-Bold.ttf'));
 doc.registerFont('serif',path.join(__dirname,'../assets/fonts/InstrumentSerif-Regular.ttf'));
 const chunks=[];
 const done=new Promise((resolve,reject)=>{doc.on('data',x=>chunks.push(x));doc.on('end',()=>resolve(Buffer.concat(chunks)));doc.on('error',reject);});
 const links=[];
 const painter={
  page:title=>{
   doc.addPage({size:'A4',margin:0});
   doc.outline.addItem(title);
  },
  height:(t,w,s,f)=>doc.font(f).fontSize(s).heightOfString(t,{width:w,lineGap:2}),
  text:(t,x,y,w,s,f,c,align='left')=>doc.font(f).fontSize(s).fillColor(c).text(t,x,y,{width:w,lineGap:2,align}),
  line:(x,y,xx,yy,c)=>doc.moveTo(x,y).lineTo(xx,yy).strokeColor(c).lineWidth(.6).stroke(),
  rect:(x,y,w,h,c,b,r=0)=>{const shape=r?doc.roundedRect(x,y,w,h,r):doc.rect(x,y,w,h);return b?shape.lineWidth(.6).fillAndStroke(c,b):shape.fill(c);},
  image:(data,x,y,w,h)=>doc.image(data,x,y,{width:w,height:h}),
  link:(x,y,w,h,target)=>links.push({page:doc.bufferedPageRange().count-1,x,y,w,h,target})
 };
 draw(painter,pages);
 if(doc.bufferedPageRange().count!==pages.length)throw new Error('A paginação do PDF excedeu a leitura.');
 for(const l of links){doc.switchToPage(l.page);if(typeof l.target==='number')doc.goTo(l.x,l.y,l.w,l.h,'pagina'+l.target);else doc.link(l.x,l.y,l.w,l.h,l.target);}
 for(let i=0;i<pages.length;i++){doc.switchToPage(i);doc.addNamedDestination('pagina'+(i+1),'Fit');}
 doc.end();return done;
}
module.exports={renderConsulta};
