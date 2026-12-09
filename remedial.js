/* 보충학습: 함께온쌤 시험에서 기준에 못 미치면 학생 홈에 '보충학습 필요' 버튼이 생김
   - 영어: 맞은 개수가 REM_EN_MIN(70)개 미만이면 탈락 (100문항 기준, 문항 수가 다르면 70% 비율)
   - 수학: 틀린 문제가 REM_MATH_WRONG(2)개 이상이면 탈락
   - 학생은 버튼을 눌러 선생님께 보여 주고, 교사가 관리자 화면에서 '확인'을 누르면 사라짐
   데이터: pub/remedial/{학생id}/{e06 | m6} = {at}   ← 교사(관리자)만 쓸 수 있음 */
const REM_EN_MIN=70,REM_MATH_WRONG=2;
const remDt=d=>{const m=/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/.exec(String(d||''));return m?(+m[2])+'/'+(+m[3]):String(d||'')};
const remDone=(sid,k)=>!!(((DATA.remedial||{})[sid]||{})[k]);

/* 학생 한 명의 탈락 목록 (확인된 것 포함, done 표시) */
function remAll(s){const out=[];
  if(typeof vocabKeys==='function')vocabKeys('pre').forEach(k=>{const r=(s.vocabResults||{})[k];if(!(r&&r.completed))return;
    const tot=+r.total||100,sc=+r.score||0,min=Math.ceil(tot*REM_EN_MIN/100);if(sc>=min)return;
    const m=/Day (\d+)/.exec(k),d=m?+m[1]:0;
    out.push({k:'e'+pad2(d),sub:'영어',day:d,label:`함께온쌤(영어) Day ${d}`,score:`${sc} / ${tot}개`,need:`${min}개 이상 통과`,date:remDt(r.date),
      wrong:arr(r.wrongList).map(w=>`${w.word} (${w.correct})`),done:remDone(s.id,'e'+pad2(d))})});
  if(typeof PRE_MATH!=='undefined')Object.keys(PRE_MATH.schedule).forEach(k=>{const r=(s.preMathResults||{})[k];if(!(r&&r.completed))return;
    const it=arr(r.items).filter(x=>x&&!x.review),ok=it.filter(x=>x.correct).length,ng=it.length-ok;if(!it.length||ng<REM_MATH_WRONG)return;
    const d=+k.slice(3);
    out.push({k:'m'+d,sub:'수학',day:d,label:`함께온쌤(수학) Day ${d}`,score:`${ok} / ${it.length}문제`,need:`${REM_MATH_WRONG}문제 이상 틀리면 보충`,date:remDt(r.date),
      wrong:it.filter(x=>!x.correct).map(x=>{const p=PRE_MATH.problems[x.id]||{};return`${p.exam||''} ${p.no?p.no+'번':''} · ${p.topic||''}`.trim()}),done:remDone(s.id,'m'+d)})});
  return out.sort((a,b)=>a.sub===b.sub?a.day-b.day:a.sub==='영어'?-1:1)}
const remList=s=>remAll(s).filter(x=>!x.done);

/* 학생 홈 카드 */
function remCard(s){const L=remList(s);if(!L.length)return'';
  return`<div class="rem-card dcard"><div class="rem-h">${ic('triangle-alert')} <b>보충학습 필요</b> <span class="small">${L.length}개 · 버튼을 눌러 선생님께 보여 주세요</span></div>
    <div class="rem-btns">${L.map(x=>`<button class="btn rem-btn" onclick="showRem('${x.k}')">${ic('book-open')} ${esc(x.label)} 보충학습</button>`).join('')}</div></div>`}
function showRem(k){const s=getMe(),x=remList(s).find(y=>y.k===k);if(!x)return;
  const MAX=15,w=x.wrong.slice(0,MAX).map(t=>'· '+t).join('\n')+(x.wrong.length>MAX?`\n…외 ${x.wrong.length-MAX}개`:'');
  uiAlert(`${x.label} 보충학습\n${s.name} · 응시 ${x.date}\n점수: ${x.score} (${x.need})\n\n틀린 ${x.sub==='영어'?'단어':'문제'} ${x.wrong.length}개\n${w}\n\n선생님께 이 화면을 보여 주세요. 선생님이 확인하면 버튼이 사라져요.`,{icon:'book-open',error:false,ok:'닫기'})}

/* 관리자: 확인 대기 목록 */
function renderARemedial(){const el=$('adminRemedial');if(!el)return;
  const rows=DATA.students.map(s=>({s,L:remList(s)})).filter(x=>x.L.length),n=rows.reduce((a,x)=>a+x.L.length,0);
  const done=[];DATA.students.forEach(s=>remAll(s).filter(x=>x.done).forEach(x=>done.push({s,x,at:+(DATA.remedial[s.id][x.k].at)||0})));done.sort((a,b)=>b.at-a.at);
  el.innerHTML=`<div class="admin-section rem-admin"><div class="flex"><b>${ic('book-open')} 보충학습 확인 <span class="${n?'red':'green'}">${n?n+'건 대기':'대기 없음'}</span></b>
      <div class="flex" style="gap:6px">${n?`<button class="btn btn-ghost btn-sm" onclick="remConfirmAll()">전체 모두 확인</button>`:''}<button class="btn btn-ghost btn-sm" onclick="pull().then(renderARemedial)">${ic('rotate-ccw')} 새로고침</button></div></div>
    <div class="small" style="margin:6px 0 10px">함께온쌤 영어 ${REM_EN_MIN}개 미만, 수학 ${REM_MATH_WRONG}문제 이상 틀리면 학생 홈에 '보충학습' 버튼이 생겨요. 보충학습을 확인하고 <b>확인</b>을 누르면 학생 화면에서 사라져요.</div>
    ${rows.length?rows.map(({s,L})=>`<div class="rem-row"><div class="rem-nm"><b>${esc(s.name)}</b>${L.length>1?`<button class="btn btn-ghost btn-sm" onclick="remConfirm('${esc(s.id)}','*')">모두 확인</button>`:''}</div>
      <div class="rem-items">${L.map(x=>`<div class="rem-it"><span class="rem-tag ${x.sub==='영어'?'en':'ma'}">${x.sub}</span><span class="rem-lb">Day ${x.day} <small>${esc(x.score)} · ${esc(x.date)}</small></span>
        <button class="btn btn-ghost btn-sm" onclick="remDetail('${esc(s.id)}','${x.k}')">${ic('eye')}</button><button class="btn btn-primary btn-sm" onclick="remConfirm('${esc(s.id)}','${x.k}')">${ic('check')} 확인</button></div>`).join('')}</div></div>`).join('')
      :'<div class="small">보충학습이 필요한 학생이 없어요.</div>'}
    ${done.length?`<details class="rem-log"><summary>확인 완료 기록 (${done.length})</summary>${done.slice(0,40).map(({s,x,at})=>`<div class="rem-it"><span class="rem-tag ${x.sub==='영어'?'en':'ma'}">${x.sub}</span><span class="rem-lb">${esc(s.name)} · Day ${x.day} <small>${esc(x.score)}${at?' · 확인 '+keyLabel(kstKey(at))+' '+hmOf(at):''}</small></span><button class="btn btn-ghost btn-sm" onclick="remUndo('${esc(s.id)}','${x.k}')">되돌리기</button></div>`).join('')}</details>`:''}</div>`}
function remDetail(sid,k){const s=DATA.students.find(x=>x.id===sid);if(!s)return;const x=remAll(s).find(y=>y.k===k);if(!x)return;
  uiAlert(`${s.name} · ${x.label}\n점수: ${x.score} (${x.need}) · 응시 ${x.date}\n\n틀린 ${x.sub==='영어'?'단어':'문제'} ${x.wrong.length}개\n${x.wrong.map(t=>'· '+t).join('\n')}`,{icon:'book-open',error:false})}
async function remConfirm(sid,k){const s=DATA.students.find(x=>x.id===sid);if(!s)return;
  const ks=k==='*'?remList(s).map(x=>x.k):[k];if(!ks.length)return;
  if(k==='*'&&!await uiConfirm(`${s.name} 학생의 보충학습 ${ks.length}건을 모두 확인할까요?`))return;
  const at=Date.now(),upd={};DATA.remedial=DATA.remedial||{};DATA.remedial[sid]=DATA.remedial[sid]||{};
  ks.forEach(x=>{upd['pub/remedial/'+sid+'/'+x]={at};DATA.remedial[sid][x]={at}});
  if(await dbUpdate(upd))toast(`✅ ${s.name} 보충학습 확인`);renderARemedial()}
async function remConfirmAll(){const L=[];DATA.students.forEach(s=>remList(s).forEach(x=>L.push([s.id,x.k])));if(!L.length)return;
  if(!await uiConfirm(`대기 중인 보충학습 ${L.length}건을 모두 확인할까요?
지난 시험 기록을 한 번에 정리할 때 쓰세요. 확인 완료 기록에서 하나씩 되돌릴 수 있어요.`))return;
  const at=Date.now(),upd={};DATA.remedial=DATA.remedial||{};L.forEach(([sid,k])=>{upd['pub/remedial/'+sid+'/'+k]={at};(DATA.remedial[sid]=DATA.remedial[sid]||{})[k]={at}});
  if(await dbUpdate(upd))toast('✅ '+L.length+'건 확인');renderARemedial()}
async function remUndo(sid,k){const s=DATA.students.find(x=>x.id===sid);if(!s)return;
  if(!await uiConfirm(`${s.name} 학생의 확인을 되돌릴까요?\n학생 화면에 보충학습 버튼이 다시 나타나요.`))return;
  if(DATA.remedial&&DATA.remedial[sid])delete DATA.remedial[sid][k];
  await dbUpdate({['pub/remedial/'+sid+'/'+k]:null});renderARemedial()}
