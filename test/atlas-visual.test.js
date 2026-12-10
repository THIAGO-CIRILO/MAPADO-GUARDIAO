'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {selecionar}=require('../api/_atlas_visual.js');
const {mapa}=require('./consulta-fixture.js');

const catalogo=[
 {id:7,categoria:'guardiao',guardioes:['controle'],temas:[]},
 {id:12,categoria:'guardiao',guardioes:['invisibilidade'],temas:[]},
 {id:14,categoria:'situacao',guardioes:['controle'],temas:['cobrar']},
 {id:27,categoria:'situacao',guardioes:['controle'],temas:['descanso','culpa']},
 {id:29,categoria:'situacao',guardioes:['controle','adiamento'],temas:['carreira']},
 {id:40,categoria:'referencia',guardioes:['controle'],temas:['decisao']}
];

test('Atlas cruza o Guardião principal com o assunto das respostas abertas',()=>{
 assert.deepEqual(selecionar(catalogo,'Código do Controle',mapa().resultado.entrada_consulta),[7,29,14]);
 assert.deepEqual(selecionar(catalogo,'O Invisível',{questao:'Quero mudar de trabalho'}),[12]);
 assert.deepEqual(selecionar(catalogo,'O Vigia',{questao:'Dúvida sobre meu orçamento doméstico'}),[7,14,27]);
 assert.deepEqual(selecionar(catalogo,'O Vigia',{questao:'Sinto culpa quando descanso'}),[7,27,14]);
 assert.deepEqual(selecionar(catalogo,'O Vigia',{questao:'Quero descansar',receio:'Tenho prazos em aberto'}),[7,14,27]);
 assert.deepEqual(selecionar(catalogo,'O Vigia',{receio:'Mudar de trabalho'}),[7,14,27]);
 assert.deepEqual(selecionar(catalogo,'O Vigia',{questao:'Quero decidir'}),[7,14,27]);
 assert.deepEqual(selecionar(catalogo,'Guardião desconhecido',{questao:'Quero mudar de trabalho'}),[]);
});
