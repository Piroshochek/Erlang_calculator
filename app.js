/* Интерфейс отделён от расчётов. Все шесть задач решает erlang.js. */
(function () {
  'use strict';
  const tasks = [
    {id:1,short:'Оценка качества',pair:'a, v → p, m',title:'Качество при заданном ресурсе',fields:['a','v'],example:{a:12,v:16},description:'Введите предложенную нагрузку и число каналов. Программа найдёт вероятность отказа и среднюю занятость.',rule:'a ≥ 0; v — целое от 1 до 10 000.'},
    {id:2,short:'Число каналов',pair:'a, p → v, m',title:'Ресурс под заданную норму потерь',fields:['a','p'],example:{a:12,p:.01},description:'Найдём минимальное число каналов, при котором вероятность отказа строго меньше заданной нормы.',rule:'p вводится как доля: 1% = 0,01. Требование к результату: B(v, a) < p.'},
    {id:3,short:'Ресурс по занятости',pair:'a, m → v, p',title:'Число каналов по нагрузке и занятости',fields:['a','m'],example:{a:12,m:11.88},description:'По заданным a и m получим целевую долю потерь. После подбора целого числа каналов пересчитаем фактическую занятость.',rule:'Для положительной a требуется 0 ≤ m < a. Допускается отдельный случай a = m = 0.'},
    {id:4,short:'Нагрузка по занятости',pair:'v, m → a, p',title:'Нагрузка при известной занятости',fields:['v','m'],example:{v:20,m:11.88245232695923},description:'Найдём нагрузку, при которой система с v каналами имеет заданное среднее число занятых каналов m.',rule:'Требуется 0 ≤ m < v. Равенство m = v при конечной нагрузке недостижимо.'},
    {id:5,short:'Допустимая нагрузка',pair:'v, p → a, m',title:'Нагрузка при заданных каналах и потерях',fields:['v','p'],example:{v:20,p:.01},description:'Решим уравнение B(v, a) = p методом деления интервала пополам. Получим предельную нагрузку для этой доли потерь.',rule:'v — положительное целое; 0 < p < 1. p = 0,01 соответствует 1% отказов.'},
    {id:6,short:'Нагрузка и ресурс',pair:'p, m → a, v',title:'Ресурс по потерям и средней занятости',fields:['p','m'],example:{p:.01,m:11.88},description:'Сначала вычислим a = m / (1 − p), затем подберём минимальное целое v и уточним фактические показатели.',rule:'Заданные p и m определяют расчётную нагрузку. Фактические p и m после подбора v могут отличаться.'}
  ];
  const fields = {
    a:{label:'Предложенная нагрузка a',unit:'Эрл',hint:'От 0 до 1 000 000 Эрл'},
    v:{label:'Число каналов v',unit:'кан.',hint:'Целое число от 1 до 10 000'},
    p:{label:'Доля потерь p',unit:'доля',hint:'0 < p < 1. Можно использовать запятую или точку'},
    m:{label:'Средняя занятость m',unit:'кан.',hint:'Среднее значение может быть дробным'}
  };
  const byId = id => document.getElementById(id);
  let currentTask = 2;
  let currentResult = null;
  const savedInputs = Object.fromEntries(tasks.map(t=>[t.id,{...t.example}]));
  function fmt(value, digits=9) {
    if (value===0) return '0';
    if (Math.abs(value)<1e-7 || Math.abs(value)>=1e9) return value.toExponential(5).replace('.',',');
    return value.toLocaleString('ru-RU',{maximumSignificantDigits:digits});
  }

  function selectTask(id,values) {
    currentTask=id;if(values)savedInputs[id]={...values};
    const t=tasks[id-1];renderNavigation();byId('task-label').textContent='Задача '+id+' · '+t.pair;byId('task-title').textContent=t.title;byId('task-description').textContent=t.description;byId('input-rule').textContent=t.rule;
    const wrap=byId('input-fields');wrap.replaceChildren();
    for(const key of t.fields) {
      const f=fields[key],box=document.createElement('div');box.className='field';const label=addText(box,'label',f.label);label.htmlFor='input-'+key;
      const iw=document.createElement('div');iw.className='input-wrap';const input=document.createElement('input');input.id='input-'+key;input.name=key;input.type='text';input.inputMode=key==='v'?'numeric':'decimal';input.autocomplete='off';input.spellcheck=false;input.value=String(savedInputs[id][key]).replace('.',',');input.setAttribute('aria-describedby','hint-'+key);input.addEventListener('input',()=>{savedInputs[id][key]=input.value;byId('result-section').hidden=true;byId('error-message').hidden=true;currentResult=null;});iw.append(input);addText(iw,'span',f.unit);box.append(iw);const hint=addText(box,'p',f.hint,'hint');hint.id='hint-'+key;wrap.append(box);
    }
    calculate();
  }
  function getInputs() {
    const result={};for (const key of tasks[currentTask-1].fields) {
      const input=byId('input-'+key),s=input.value.trim().replace(',','.');
      if(!s)throw new Error('Заполните поле «'+fields[key].label+'».');
      if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(s))throw new Error('В поле «'+fields[key].label+'» нужно ввести число.');
      result[key]=Number(s);if(!Number.isFinite(result[key]))throw new Error('В поле «'+fields[key].label+'» нужно конечное число.');savedInputs[currentTask][key]=input.value;
    }return result;
  }

  function saveResult() {
    if(!currentResult)return;const r=currentResult;const lines=['КАЛЬКУЛЯТОР ЭРЛАНГА — ПРОЕКТНАЯ ГРУППА 4','Задача '+r.task+': '+tasks[r.task-1].title,'','Исходные данные:',...Object.entries(r.inputs).map(([key,val])=>key+' = '+val),'','Фактический результат:',`a = ${r.a} Эрл`,`v = ${r.v} каналов`,`p = ${r.p} (${pct(r.p)})`,`m = ${r.m} канала`,'',...(r.steps||[]),'',r.method];
    if(r.previous)lines.push(`Проверка меньшего ресурса: v = ${r.previous.v}, p = ${r.previous.p}`);if(r.bracket)lines.push('Интервал по a: ['+r.bracket.join('; ')+']');if(Number.isFinite(r.residual))lines.push('Невязка: '+r.residual);
    const blob=new Blob(['\ufeff'+lines.join('\r\n')],{type:'text/plain;charset=utf-8'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='Расчёт_Эрланга_задача_'+r.task+'.txt';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  byId('calculator-form').addEventListener('submit',e=>{e.preventDefault();calculate();});
  byId('example-button').addEventListener('click',()=>selectTask(currentTask,tasks[currentTask-1].example));
  byId('growth-button').addEventListener('click',()=>{selectTask(2,{a:15,p:.01});byId('task-title').scrollIntoView({behavior:'smooth',block:'start'});});
  byId('save-button').addEventListener('click',saveResult);
  renderCase();selectTask(2);
})();
