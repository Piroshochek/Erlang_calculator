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
  function pct(value) { return fmt(value*100,7)+'%'; }
  function compareProbabilities(a,sign,b) {
    if(pct(a)===pct(b))return String(a).replace('.',',')+' '+sign+' '+String(b).replace('.',',')+' (доли)';
    return pct(a)+' '+sign+' '+pct(b);
  }
  function addText(parent,tag,text,className='') { const e=document.createElement(tag);e.textContent=text;if(className)e.className=className;parent.append(e);return e; }
  function renderNavigation() {
    const nav=byId('task-navigation');nav.replaceChildren();
    for (const t of tasks) {
      const b=document.createElement('button');b.type='button';b.className='task-button'+(t.id===currentTask?' active':'');b.dataset.task=String(t.id);b.setAttribute('aria-pressed',String(t.id===currentTask));
      addText(b,'span',String(t.id),'num');const label=document.createElement('span');addText(label,'strong',t.short);addText(label,'small',t.pair);b.append(label);b.addEventListener('click',()=>selectTask(t.id));nav.append(b);
    }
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
  function calculate() {
    byId('error-message').hidden=true;
    try { currentResult=Erlang.solveTask(currentTask,getInputs());renderResult(currentResult);byId('result-section').hidden=false; }
    catch(error){currentResult=null;byId('result-section').hidden=true;byId('error-message').textContent=error.message;byId('error-message').hidden=false;}
  }
  function checkRow(label,value,kind='') { const row=document.createElement('div');row.className='check-row '+kind;addText(row,'span',label);addText(row,'strong',value);byId('check-content').append(row); }
  function renderResult(r) {
    const wrap=byId('result-values');wrap.replaceChildren();
    const metrics=[['a','Нагрузка a',fmt(r.a,8),'Эрл'],['v','Число каналов v',fmt(r.v),'каналов'],['p','Фактические потери p',pct(r.p),fmt(r.p,8)+' доли'],['m','Фактическая занятость m',fmt(r.m,8),'канала в среднем']];
    for(const [key,label,value,unit] of metrics) {const box=document.createElement('div');box.className='result-value'+((![1,4,5].includes(r.task)&&key==='v')||([4,5].includes(r.task)&&key==='a')?' main':'');addText(box,'span',label,'metric-label');addText(box,'strong',value);addText(box,'span',unit,'unit');wrap.append(box);}
    let caption='Средняя загрузка одного канала m / v = '+pct(r.m/r.v)+'.';
    if(r.target && Number.isFinite(r.target.p))caption+=' Заданная граница потерь: '+pct(r.target.p)+'.';
    if(r.target && Number.isFinite(r.target.m))caption+=' Заданная средняя занятость: '+fmt(r.target.m)+' кан.';
    if(r.p===0&&r.a>0)caption+=' Значение p меньше представимого диапазона Number и отображается как 0.';
    byId('result-caption').textContent=caption;
    const ol=byId('calculation-steps');ol.replaceChildren();for(const text of (r.steps||[]))addText(ol,'li',text);
    byId('method-info').textContent=r.method+(r.iterations?' · Число шагов: '+r.iterations:'');
    byId('check-content').replaceChildren();
    if(r.previous&&r.target&&Number.isFinite(r.target.p)) {
      byId('check-title').textContent='Почему достаточно именно '+r.v+' каналов';
      checkRow((r.v-1)+' каналов',compareProbabilities(r.previous.p,'≥',r.target.p),'bad');
      checkRow(r.v+' каналов',compareProbabilities(r.p,'<',r.target.p),'good');
      addText(byId('check-content'),'p','При меньшем ресурсе норма ещё не выполнена. Найдено минимальное целое число каналов.','check-note');
    } else if([2,3,6].includes(r.task)) {
      byId('check-title').textContent='Проверка ресурса';checkRow('Минимальное разрешённое v',String(r.v),'good');
      addText(byId('check-content'),'p','В рабочей области калькулятора допускается не меньше одного канала.','check-note');
    } else {
      byId('check-title').textContent='Проверка результата';checkRow('Обслуженная нагрузка a · (1 − p)',fmt(r.a*(1-r.p),9)+' Эрл');checkRow('Средняя занятость m',fmt(r.m,9)+' кан.','good');
      if(Number.isFinite(r.residual))checkRow('Абсолютная невязка',fmt(Math.abs(r.residual),7));
      addText(byId('check-content'),'p',r.task===1?'Предложенная нагрузка распределяется между обслуженными и потерянными заявками.':'Обратная подстановка проверяет найденную нагрузку. Результат приближённый, как и любое численное решение.','check-note');
    }
    drawPlot(r);
  }
  function drawPlot(r) {
    const left=Math.max(1,r.v-8),right=Math.min(Erlang.LIMITS.vMax,r.v+8);const points=[];
    for(let v=left;v<=right;v++)points.push({v,p:Erlang.erlangB(v,r.a)});
    const target=r.target&&Number.isFinite(r.target.p)?r.target.p:null;
    let ymax=Math.max(...points.map(q=>q.p),target||0);if(ymax===0)ymax=1e-6;ymax=Math.min(1,ymax*1.12);
    const W=800,H=250,L=65,R=25,T=21,B=43,x=v=>L+(v-left)/Math.max(1,right-left)*(W-L-R),y=p=>T+(1-p/ymax)*(H-T-B);
    const grid=[];
    for(let i=0;i<=4;i++){const value=ymax*i/4,yy=y(value);grid.push(`<line x1="${L}" y1="${yy}" x2="${W-R}" y2="${yy}" stroke="#dce5e1"/><text x="${L-10}" y="${yy+4}" text-anchor="end" fill="#607376" font-size="12">${pct(value)}</text>`);}
    const ticks=[...new Set([left,Math.round(left+(right-left)/4),Math.round((left+right)/2),Math.round(left+3*(right-left)/4),right])];
    for(const v of ticks)grid.push(`<text x="${x(v)}" y="${H-17}" text-anchor="middle" fill="#607376" font-size="12">${v}</text>`);
    const path=points.map((q,i)=>(i?'L':'M')+x(q.v).toFixed(2)+','+y(q.p).toFixed(2)).join(' ');
    const threshold=target===null?'':`<line x1="${L}" y1="${y(target)}" x2="${W-R}" y2="${y(target)}" stroke="#b45f29" stroke-width="1.5" stroke-dasharray="5 4"/><text x="${W-R}" y="${Math.max(T+12,y(target)-7)}" text-anchor="end" font-size="12" fill="#a05224">граница ${pct(target)}</text>`;
    byId('loss-plot').innerHTML=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Вероятность отказа в зависимости от числа каналов при постоянной нагрузке" xmlns="http://www.w3.org/2000/svg" style="font-family:Segoe UI,Arial,sans-serif">${grid.join('')}${threshold}<path d="${path}" fill="none" stroke="#227565" stroke-width="2.8"/>${points.map(q=>`<circle cx="${x(q.v)}" cy="${y(q.p)}" r="${q.v===r.v?5:2.6}" fill="${q.v===r.v?'#183238':'#227565'}"><title>v = ${q.v}; p = ${pct(q.p)}</title></circle>`).join('')}<text x="${W-R}" y="${H-1}" text-anchor="end" font-size="11" fill="#607376">число каналов v</text></svg>`;
    byId('plot-subtitle').textContent='a = '+fmt(r.a,7)+' Эрл · v от '+left+' до '+right;
  }
  function renderCase() {
    const body=byId('case-table');for(const [label,a,v,highlight]of[['Исходный шлюз',12,16,false],['Ресурс для нормы 1%',12,20,true],['Рост нагрузки, ресурс прежний',15,20,false],['Ресурс после роста нагрузки',15,24,true]]) {
      const tr=document.createElement('tr');if(highlight)tr.className='row-recommended';for(const text of[label,a+' Эрл',String(v),pct(Erlang.erlangB(v,a))])addText(tr,'td',text);body.append(tr);
    }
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
