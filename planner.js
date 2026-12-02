/* 함께온쌤 플래너
   - 첫 화면: 달력 → 날짜를 누르면 그날 플래너 (과목·단원·할 일·계획 시간·실제 시간·완료)
   - 열품타식 타이머(▶/■)로 실제 공부 시간 기록 + 10분 단위 타임테이블
   - 못 한 계획은 다음 날로 미루기 / 다음 날 한꺼번에 가져오기, 어제 계획 복사
   - 오늘 플래너를 계획 N개 이상 쓰면 하루 1번 보상 포인트 (교사 설정, 기본 100P · 3개)
   데이터(본인·교사만 읽기): planner/{학생id}/{YYYY-MM-DD} = {items:{id:{subj,unit,task,start,plan,actSec,done,sess,run,movedTo,from,at}}, goal, memo, rewarded, comment}
   요약(통계·관리자용): pub/students/{id}/plannerDays/{날짜} = {n, done, min, rw}
   설정: pub/planner/config = {points, minItems} */
const P_DEF={points:100,minItems:3};
const P_SUBJ=[['국어','#f97316'],['영어','#3b82f6'],['수학','#ef4444'],['과학','#10b981'],['사회','#a855f7'],['한국사','#eab308'],['기타','#64748b']];
const pColor=s=>(P_SUBJ.find(x=>x[0]===s)||P_SUBJ[6])[1];
const pCfg=()=>Object.assign({},P_DEF,((DATA.planner||{}).config)||{});
let pLastSubj='수학',PLAN=null,planView='cal',planMonth=null,planDate=null,planTick=null,planAddOpen=false;
const pKeyAdd=(key,n)=>{const[y,m,d]=key.split('-').map(Number);return kstKey(Date.UTC(y,m-1,d+n,3)-KST_MS+KST_MS)};
const pMin=sec=>Math.round((sec||0)/60);
const fmtMin=m=>{m=Math.round(m||0);const h=Math.floor(m/60);return h?(m%60?`${h}시간 ${m%60}분`:`${h}시간`):`${m}분`};
const fmtShort=m=>{m=Math.round(m||0);const h=Math.floor(m/60);return h?`${h}h${m%60?pad2(m%60):''}`:`${m}m`};
const fmtClock=sec=>{sec=Math.max(0,Math.floor(sec));const h=Math.floor(sec/3600),m=Math.floor(sec%3600/60),s=sec%60;return(h?h+':'+pad2(m):m)+':'+pad2(s)};
const pDay=key=>(PLAN&&PLAN[key])||{};
const pItems=key=>Object.entries(pDay(key).items||{}).map(([id,it])=>Object.assign({id},it));
const pLive=it=>(it.actSec||0)+(it.run?(Date.now()-it.run)/1000:0);
function pSum(key){const it=pItems(key),act=it.filter(x=>!x.movedTo);return{n:act.length,done:act.filter(x=>x.done).length,min:pMin(it.reduce((a,x)=>a+(x.actSec||0),0)),plan:act.reduce((a,x)=>a+(+x.plan||0),0),moved:it.filter(x=>x.movedTo).length}}
const pBase=()=>'planner/'+cu.id+'/';
/* 저장: 바뀐 경로 + 요약 갱신 */
async function pSave(key,upd){upd=upd||{};const s=pSum(key),day=pDay(key);
  upd[SP(cu.id)+'/plannerDays/'+key]=s.n||s.min||day.memo?{n:s.n,done:s.done,min:s.min,rw:!!day.rewarded}:null;
  return dbUpdate(upd)}
async function pLoad(){try{PLAN=await api('planner/'+cu.id)||{}}catch(e){PLAN={};uiAlert('플래너를 불러오지 못했어요: '+e.message)}}

/* ───── 화면 ───── */
async function renderPlanner(){const el=$('s-planner');if(!el)return;if(PLAN===null){el.innerHTML='<div class="empty">플래너를 불러오는 중…</div>';await pLoad()}
  if(!planMonth){const p=kstParts();planMonth={y:p.y,m:p.m}}if(!planDate)planDate=kstKey();
  clearInterval(planTick);planTick=null;
  if(planView==='day')renderPlanDay();else if(planView==='week')renderPlanWeek();else if(planView==='stats')renderPlanStats();else renderPlanCal()}
function pSeg(){const b=(v,icon,label)=>`<button role="tab" class="${planView===v?'on':''}" onclick="planGo('${v}')">${ic(icon)} ${label}</button>`;
  return`<div class="pm-seg four" role="tablist">${b('cal','calendar-days','달력')}${b('day','notebook-pen',planDate===kstKey()?'오늘':keyLabel(planDate))}${b('week','calendar-check','주간 시간표')}${b('stats','chart-column','통계')}</div>`}
function planGo(v,key){planView=v;if(key)planDate=key;renderPlanner();window.scrollTo(0,0)}

/* 달력 */
function renderPlanCal(){const{y,m}=planMonth,first=new Date(Date.UTC(y,m-1,1)).getUTCDay(),days=new Date(Date.UTC(y,m,0)).getUTCDate(),today=kstKey();
  let cells='';for(let i=0;i<first;i++)cells+='<div class="pc-cell empty"></div>';
  let wrote=0,mins=0,done=0,n=0;
  for(let d=1;d<=days;d++){const key=y+'-'+pad2(m)+'-'+pad2(d),s=pSum(key),day=pDay(key),w=(first+d-1)%7;if(s.n){wrote++;done+=s.done;n+=s.n}mins+=s.min;
    const pct=s.n?Math.round(s.done/s.n*100):0;
    cells+=`<button class="pc-cell${key===today?' today':''}${key===planDate?' sel':''}${w===0?' sun':w===6?' sat':''}" onclick="planGo('day','${key}')"><span class="pc-d">${d}</span>${day.rewarded?'<span class="pc-star">★</span>':''}
      ${s.n?`<span class="pc-bar"><i style="width:${pct}%"></i></span><span class="pc-meta">${s.done}/${s.n}${s.min?' · '+fmtShort(s.min):''}</span>`:(s.min?`<span class="pc-meta">${fmtShort(s.min)}</span>`:'')}</button>`}
  $('s-planner').innerHTML=pSeg()+`<div class="auction-card"><div class="flex"><button class="btn btn-ghost btn-sm" onclick="planMonthMove(-1)">${ic('chevron-left')}</button><div class="ac-title">${y}년 ${m}월</div><button class="btn btn-ghost btn-sm" onclick="planMonthMove(1)">${ic('chevron-right')}</button></div>
    <div class="pc-week">${WEEK.map((w,i)=>`<span class="${i===0?'sun':i===6?'sat':''}">${w}</span>`).join('')}</div><div class="pc-grid">${cells}</div>
    <div class="pc-legend"><span><i class="bar"></i>완료율</span><span>완료/계획 · 공부 시간</span><span class="pc-star">★</span> 보상 받은 날</div>
    <div class="pm-sum"><div><small>이번 달 작성</small><b>${wrote}일</b></div><div><small>공부 시간</small><b>${fmtShort(mins)}</b></div><div><small>완료율</small><b>${n?Math.round(done/n*100):0}%</b></div><div><small>연속 작성</small><b class="orange">${pStreak()}일</b></div></div>
    <button class="btn btn-primary btn-full" style="margin-top:12px" onclick="planGo('day','${today}')">${ic('notebook-pen')} 오늘 플래너 쓰기</button></div>`}
function planMonthMove(k){let{y,m}=planMonth;m+=k;if(m<1){m=12;y--}if(m>12){m=1;y++}planMonth={y,m};renderPlanCal()}
function pStreak(){let k=kstKey(),n=0;if(!pSum(k).n)k=pKeyAdd(k,-1);while(pSum(k).n){n++;k=pKeyAdd(k,-1)}return n}

/* 하루 플래너 */
function renderPlanDay(){const key=planDate,today=kstKey(),day=pDay(key),items=pItems(key).sort((a,b)=>(a.start||'99')<(b.start||'99')?-1:(a.start||'99')>(b.start||'99')?1:(a.at||0)-(b.at||0)),s=pSum(key),cfg=pCfg();
  const goal=+day.goal||0,isToday=key===today,past=key<today;
  /* 지난 날 못 한 계획 가져오기 (최근 7일) */
  let carry=null;if(!past)for(let i=1;i<=7;i++){const k=pKeyAdd(key,-i),left=pItems(k).filter(x=>!x.done&&!x.movedTo);if(left.length){carry={k,n:left.length};break}}
  const prevItems=pItems(pKeyAdd(key,-1)).filter(x=>!x.movedTo);
  const rate=s.plan?Math.min(100,Math.round(s.min/s.plan*100)):0;
  let h=pSeg()+`<div class="auction-card"><div class="flex"><button class="btn btn-ghost btn-sm" onclick="planGo('day','${pKeyAdd(key,-1)}')">${ic('chevron-left')}</button>
    <div class="ac-title" style="text-align:center">${keyLabel(key)}${isToday?' <span class="badge badge-active">오늘</span>':''}</div><button class="btn btn-ghost btn-sm" onclick="planGo('day','${pKeyAdd(key,1)}')">${ic('chevron-right')}</button></div>
    <div class="pd-sum"><div><small>목표</small><b><input class="pd-goal" type="number" min="0" step="10" value="${goal||''}" placeholder="0" onchange="planSetGoal(this.value)">분</b></div><div><small>계획</small><b>${fmtShort(s.plan)}</b></div><div><small>실제 공부</small><b class="green" id="pdTotal">${fmtShort(s.min)}</b></div><div><small>완료</small><b>${s.done}/${s.n}</b></div></div>
    <div class="pd-prog"><i style="width:${goal?Math.min(100,s.min/goal*100):rate}%"></i></div><div class="small" style="text-align:right">${goal?`목표 ${fmtMin(goal)} 중 ${Math.min(100,Math.round(s.min/goal*100))}%`:`계획 시간 대비 ${rate}%`}</div></div>`;
  if(carry)h+=`<div class="pm-hint" onclick="planCarry('${carry.k}')">${ic('skip-forward')} ${keyLabel(carry.k)}에 못 한 계획 <b>${carry.n}개</b>를 이 날로 가져올까요?${ic('chevron-right')}</div>`;
  if(!items.length&&prevItems.length&&!past)h+=`<div class="pm-hint" onclick="planCopyPrev()">${ic('copy')} 어제 계획 ${prevItems.length}개를 복사해서 시작할까요?${ic('chevron-right')}</div>`;
  /* 할 일 목록 */
  h+=`<div class="auction-card sched-card"><div class="flex"><b>${ic('calendar-check')} 오늘 시간표</b><span class="small">블록을 누르면 수정 · 타이머로 공부한 시간은 초록 막대</span></div>${pSchedule([key],{day:true})}</div>`;
  h+=`<div class="pd-list">`+(items.length?items.map(it=>{const moved=!!it.movedTo,live=pLive(it),c=pColor(it.subj);
    return`<div class="pd-item${it.done?' done':''}${moved?' moved':''}" style="--c:${c}">
      <button class="pd-check" ${moved?'disabled':''} onclick="planToggle('${it.id}')" aria-label="완료">${it.done?ic('check'):''}</button>
      <div class="pd-body"><div class="pd-top"><span class="pd-subj" style="background:${c}">${esc(it.subj||'기타')}</span>${it.unit?`<span class="small">${esc(it.unit)}</span>`:''}</div>
        <div class="pd-task">${esc(it.task||'')}</div>
        <div class="pd-meta">${it.start?`<span>${ic('clock')} ${esc(it.start)}</span>`:''}<span>계획 ${fmtMin(+it.plan||0)}</span><span>실제 <b class="${it.run?'pd-run-t':''}" data-run="${it.run||''}" data-base="${it.actSec||0}">${it.run?fmtClock(live):fmtMin(pMin(live))}</b></span>${moved?`<span class="orange">→ ${keyLabel(it.movedTo)}로 미룸</span>`:''}${it.from?`<span class="small">${keyLabel(it.from)}에서 넘어옴</span>`:''}</div></div>
      <div class="pd-act">${isToday&&!moved&&!it.done?`<button class="btn btn-sm ${it.run?'btn-danger':'btn-success'}" onclick="planTimer('${it.id}')">${ic(it.run?'square':'play')} ${it.run?'정지':'시작'}</button>`:''}
        <button class="btn btn-ghost btn-sm" onclick="planEdit('${it.id}')" title="수정">${ic('pencil')}</button>${!it.done&&!moved?`<button class="btn btn-ghost btn-sm" onclick="planMove('${it.id}')" title="다음 날로 미루기">${ic('skip-forward')}</button>`:''}<button class="btn btn-ghost btn-sm" onclick="planDel('${it.id}')" title="삭제">${ic('trash-2')}</button></div></div>`}).join(''):'<div class="empty">아직 계획이 없어요. 아래에서 오늘 공부할 내용을 추가해 보세요.</div>')+`</div>`;
  /* 추가 */
  h+=`<div class="auction-card pd-add"><div class="flex" onclick="planAddOpen=!planAddOpen;renderPlanDay()" style="cursor:pointer"><b>${ic('plus')} 계획 추가</b><span class="small">${planAddOpen?'접기':'펼치기'}</span></div>${planAddOpen||!items.length?`
    <div class="pd-subjs" id="pdSubjs">${P_SUBJ.map(([n,c])=>`<button class="${n===pLastSubj?'on':''}" style="--c:${c}" onclick="planPickSubj(this,'${n}')">${n}</button>`).join('')}</div>
    <input type="hidden" id="pdSubj" value="${pLastSubj}"><div class="pd-form"><input class="inp" id="pdSubjEtc" placeholder="기타 과목 이름 (선택)" style="${pLastSubj==='기타'?'':'display:none'}">
    <input class="inp" id="pdUnit" placeholder="단원 (예: 이차방정식)"><input class="inp" id="pdTask" placeholder="할 일 (예: 개념 정리 + 문제 20개)" onkeydown="if(event.key==='Enter')planAdd()">
    <label class="small">시작 시각 <input class="inp" type="time" id="pdStart" value="${pNextStart(key)}"></label><label class="small">계획 시간(분) <input class="inp" type="number" id="pdPlan" value="60" min="0" step="10"></label></div>
    <div class="pd-quick">${[30,60,90,120].map(m=>`<button class="chip" onclick="$('pdPlan').value=${m}">${m}분</button>`).join('')}</div>
    <button class="btn btn-primary btn-full" onclick="planAdd()">${ic('plus')} 추가하기</button>`:''}</div>`;
  /* 타임테이블 */
  h+=`<div class="auction-card"><div class="flex"><b>${ic('timer')} 실제 공부 기록</b><span class="small">타이머로 공부한 시간이 10분 칸에 칠해져요</span></div>${pTimetable(key)}</div>`;
  /* 회고 · 코멘트 · 보상 */
  const canReward=isToday&&!day.rewarded&&s.n>=cfg.minItems;
  h+=`<div class="auction-card"><b>${ic('message-square')} 오늘의 회고</b><textarea class="inp pd-memo" id="pdMemo" rows="3" placeholder="오늘 잘한 점, 아쉬운 점, 내일 다짐을 한 줄로 적어 보세요">${esc(day.memo||'')}</textarea><button class="btn btn-ghost btn-sm" style="margin-top:6px" onclick="planMemo()">회고 저장</button>
    ${day.comment?`<div class="pd-comment"><b>${ic('message-square')} 선생님 코멘트</b><div>${esc(day.comment)}</div></div>`:''}</div>
  <div class="auction-card pd-reward ${day.rewarded?'got':''}"><div class="flex"><b>${ic('coins')} 플래너 작성 보상</b><span class="badge ${day.rewarded?'badge-active':'badge-ended'}">${day.rewarded?'받음 +'+cfg.points+'P':isToday?'계획 '+s.n+'/'+cfg.minItems+'개':'오늘 날짜만'}</span></div>
    <div class="small" style="margin:6px 0 10px">오늘 플래너에 계획을 ${cfg.minItems}개 이상 쓰면 하루에 한 번 ${cfg.points}P를 받아요.</div>
    ${day.rewarded?'':`<button class="btn btn-primary btn-full" ${canReward?'':'disabled'} onclick="planReward()">${ic('coins')} ${cfg.points}P 받기</button>`}</div>`;
  $('s-planner').innerHTML=h;
  if(items.some(x=>x.run))planTick=setInterval(pTickLive,1000)}
function pTickLive(){let tot=0;document.querySelectorAll('.pd-run-t').forEach(e=>{const sec=+e.dataset.base+(Date.now()-+e.dataset.run)/1000;e.textContent=fmtClock(sec)});
  const s=pSum(planDate),run=pItems(planDate).filter(x=>x.run).reduce((a,x)=>a+(Date.now()-x.run)/1000,0);const t=$('pdTotal');if(t)t.textContent=fmtShort(s.min+run/60)}
/* 10분 칸 타임테이블 (06~24시) */
function pTimetable(key){const items=pItems(key),[y,m,d]=key.split('-').map(Number),base=Date.UTC(y,m-1,d)-KST_MS;const fill={};
  items.forEach(it=>{const ss=Object.values(it.sess||{});if(it.run)ss.push({s:it.run,e:Date.now()});ss.forEach(x=>{for(let t=Math.floor((x.s-base)/6e5);t*6e5<x.e-base;t++)if(t>=0&&t<144)fill[t]=pColor(it.subj)})});
  let rows='';for(let hh=6;hh<24;hh++){let cells='';for(let c=0;c<6;c++){const t=hh*6+c;cells+=`<i${fill[t]?` style="background:${fill[t]}"`:''}></i>`}rows+=`<div class="tt-row"><span>${hh}</span>${cells}</div>`}
  const used=[...new Set(items.filter(x=>Object.keys(x.sess||{}).length||x.run).map(x=>x.subj||'기타'))];
  return`<div class="tt">${rows}</div>${used.length?`<div class="pa-legend" style="margin-top:8px">${used.map(s=>`<span><i style="background:${pColor(s)}"></i>${esc(s)}</span>`).join('')}</div>`:'<div class="small" style="margin-top:6px">아직 기록이 없어요. 할 일의 ▶ 시작 버튼을 눌러 보세요.</div>'}`}

/* ───── 동작 ───── */
const pNewId=()=>'p'+Date.now().toString(36)+Math.random().toString(36).slice(2,5);
function pSetLocal(key,path,val){PLAN[key]=PLAN[key]||{};let o=PLAN[key];const ks=path.split('/');for(let i=0;i<ks.length-1;i++){o[ks[i]]=o[ks[i]]||{};o=o[ks[i]]}if(val===null)delete o[ks.at(-1)];else o[ks.at(-1)]=val}
async function pSet(key,map){const upd={};for(const[p,v]of Object.entries(map)){pSetLocal(key,p,v);upd[pBase()+key+'/'+p]=v}return pSave(key,upd)}
function planPickSubj(btn,n){pLastSubj=n;document.querySelectorAll('#pdSubjs button').forEach(b=>b.classList.toggle('on',b===btn));$('pdSubj').value=n;$('pdSubjEtc').style.display=n==='기타'?'':'none'}
async function planAdd(){const subj=$('pdSubj').value==='기타'&&$('pdSubjEtc').value.trim()?$('pdSubjEtc').value.trim():$('pdSubj').value,task=$('pdTask').value.trim(),unit=$('pdUnit').value.trim();
  if(!task&&!unit)return uiAlert('단원이나 할 일을 적어 주세요.');const id=pNewId();
  await pSet(planDate,{['items/'+id]:{subj,unit,task,start:$('pdStart').value||'',plan:Math.max(0,parseInt($('pdPlan').value)||0),actSec:0,done:false,at:Date.now()}});
  planAddOpen=true;renderPlanDay();setTimeout(()=>{const t=$('pdTask');if(t)t.focus()},50)}
async function planToggle(id){const it=pDay(planDate).items[id];if(it.run)await planTimer(id,true);await pSet(planDate,{['items/'+id+'/done']:!it.done});renderPlanDay();if(!it.done)toast('✅ 완료!')}
async function planTimer(id,silent){const today=kstKey(),it=pDay(planDate).items[id],now=Date.now();
  if(it.run){const sec=(now-it.run)/1000,sk='s'+now.toString(36);await pSet(planDate,{['items/'+id+'/run']:null,['items/'+id+'/actSec']:Math.round((it.actSec||0)+sec),['items/'+id+'/sess/'+sk]:{s:it.run,e:now}});if(!silent)toast('⏱ '+fmtMin(sec/60)+' 기록했어요')}
  else{if(planDate!==today)return uiAlert('타이머는 오늘 플래너에서만 쓸 수 있어요.');
    for(const[k,d]of Object.entries(PLAN))for(const[oid,o]of Object.entries(d.items||{}))if(o.run){const sec=(now-o.run)/1000;await pSet(k,{['items/'+oid+'/run']:null,['items/'+oid+'/actSec']:Math.round((o.actSec||0)+sec),['items/'+oid+'/sess/s'+now.toString(36)]:{s:o.run,e:now}})}
    await pSet(planDate,{['items/'+id+'/run']:now})}
  renderPlanDay()}
async function planEdit(id){if(pDay(planDate).items[id].run)await planTimer(id,true);const it=pDay(planDate).items[id];
  const v=await uiForm({title:'계획 수정',ok:'저장',fields:[{id:'subj',label:'과목 (국어·영어·수학·과학·사회·한국사·기타 또는 직접 입력)',value:it.subj||''},{id:'unit',label:'단원',value:it.unit||''},{id:'task',label:'할 일',value:it.task||''},
    {id:'start',label:'시작 시각',type:'time',value:it.start||''},{id:'plan',label:'계획 시간(분)',type:'number',value:+it.plan||0},{id:'act',label:'실제 공부 시간(분) — 직접 고칠 수 있어요',type:'number',value:pMin(it.actSec)}],
    validate:x=>!x.unit.trim()&&!x.task.trim()?'단원이나 할 일을 적어 주세요.':''});
  if(!v)return renderPlanDay();
  await pSet(planDate,{['items/'+id+'/subj']:v.subj.trim()||'기타',['items/'+id+'/unit']:v.unit.trim(),['items/'+id+'/task']:v.task.trim(),['items/'+id+'/start']:v.start||'',['items/'+id+'/plan']:Math.max(0,parseInt(v.plan)||0),['items/'+id+'/actSec']:Math.max(0,parseInt(v.act)||0)*60});renderPlanDay()}
async function planMove(id){const it=pDay(planDate).items[id],next=pKeyAdd(planDate,1);
  if(!await uiConfirm(`이 계획을 ${keyLabel(next)}로 미룰까요?\n"${it.task||it.unit}"`,{icon:'skip-forward',ok:'미루기'}))return;
  if(it.run)await planTimer(id,true);const nid=pNewId(),copy={subj:it.subj,unit:it.unit||'',task:it.task||'',start:it.start||'',plan:+it.plan||0,actSec:0,done:false,at:Date.now(),from:planDate};
  await pSet(next,{['items/'+nid]:copy});await pSet(planDate,{['items/'+id+'/movedTo']:next});toast('⏭ '+keyLabel(next)+'로 미뤘어요');renderPlanDay()}
async function planCarry(from){const left=pItems(from).filter(x=>!x.done&&!x.movedTo);if(!left.length)return;
  if(!await uiConfirm(`${keyLabel(from)}에 못 한 계획 ${left.length}개를 ${keyLabel(planDate)}로 가져올까요?`,{icon:'skip-forward',ok:'가져오기'}))return;
  const toMap={},fromMap={};left.forEach((it,i)=>{const nid=pNewId()+i;toMap['items/'+nid]={subj:it.subj,unit:it.unit||'',task:it.task||'',start:it.start||'',plan:+it.plan||0,actSec:0,done:false,at:Date.now()+i,from};fromMap['items/'+it.id+'/movedTo']=planDate;if(it.run)fromMap['items/'+it.id+'/run']=null});
  await pSet(planDate,toMap);await pSet(from,fromMap);toast(left.length+'개를 가져왔어요');renderPlanDay()}
async function planCopyPrev(){const prev=pKeyAdd(planDate,-1),src=pItems(prev).filter(x=>!x.movedTo);if(!src.length)return;
  const map={};src.forEach((it,i)=>map['items/'+pNewId()+i]={subj:it.subj,unit:it.unit||'',task:it.task||'',start:it.start||'',plan:+it.plan||0,actSec:0,done:false,at:Date.now()+i});
  await pSet(planDate,map);toast('어제 계획을 복사했어요');renderPlanDay()}
async function planDel(id){const it=pDay(planDate).items[id];if(!await uiConfirm(`이 계획을 삭제할까요?\n"${it.task||it.unit}"`,{ok:'삭제'}))return;await pSet(planDate,{['items/'+id]:null});renderPlanDay()}
async function planSetGoal(v){await pSet(planDate,{goal:Math.max(0,parseInt(v)||0)});renderPlanDay()}
async function planMemo(){await pSet(planDate,{memo:$('pdMemo').value.trim()});toast('회고를 저장했어요')}
async function planReward(){const key=kstKey(),cfg=pCfg();if(planDate!==key)return;await pull();const s=getMe(),day=pDay(key);
  if(day.rewarded||((s.plannerDays||{})[key]||{}).rw)return uiAlert('오늘은 이미 보상을 받았어요.');if(pSum(key).n<cfg.minItems)return uiAlert(`계획을 ${cfg.minItems}개 이상 써야 해요.`);
  pSetLocal(key,'rewarded',true);s.points+=cfg.points;const upd={[pBase()+key+'/rewarded']:true,[SP(s.id)+'/points']:s.points};addHist(s,{label:`함께온쌤 플래너 작성 ${keyLabel(key)}`,points:cfg.points,date:today()},upd);
  if(!await pSave(key,upd))return;$('studentPoints').textContent=s.points;toast('📒 플래너 작성 +'+cfg.points+'P');renderPlanDay()}

/* ───── 통계 ───── */
let planStatRange='week';
function renderPlanStats(){const today=kstKey(),n=planStatRange==='week'?7:30,keys=[];for(let i=n-1;i>=0;i--)keys.push(pKeyAdd(today,-i));
  const bySub={};let tot=0,done=0,cnt=0,wrote=0;const daily=keys.map(k=>{const s=pSum(k);tot+=s.min;done+=s.done;cnt+=s.n;if(s.n)wrote++;pItems(k).forEach(it=>{const m=pMin(it.actSec);if(m)bySub[it.subj||'기타']=(bySub[it.subj||'기타']||0)+m});return{k,min:s.min}});
  const mx=Math.max(60,...daily.map(x=>x.min)),subs=Object.entries(bySub).sort((a,b)=>b[1]-a[1]),smx=Math.max(1,...subs.map(x=>x[1]));
  /* 이번 주(최근 7일) 반 공부 시간 TOP 5 */
  const wk=[];for(let i=0;i<7;i++)wk.push(pKeyAdd(today,-i));
  const rank=DATA.students.map(st=>({st,min:wk.reduce((a,k)=>a+(((st.plannerDays||{})[k]||{}).min||0),0)})).filter(x=>x.min).sort((a,b)=>b.min-a.min);
  const myRank=rank.findIndex(x=>x.st.id===cu.id);
  $('s-planner').innerHTML=pSeg()+`<div class="auction-card"><div class="flex"><div class="ac-title">${ic('chart-column')} 나의 공부 통계</div><div class="pm-filter"><button class="${planStatRange==='week'?'on':''}" onclick="planStatRange='week';renderPlanStats()">최근 7일</button><button class="${planStatRange==='month'?'on':''}" onclick="planStatRange='month';renderPlanStats()">최근 30일</button></div></div>
    <div class="pm-sum"><div><small>총 공부 시간</small><b class="green">${fmtShort(tot)}</b></div><div><small>하루 평균</small><b>${fmtShort(tot/n)}</b></div><div><small>계획 완료율</small><b>${cnt?Math.round(done/cnt*100):0}%</b></div><div><small>작성한 날</small><b>${wrote}/${n}일</b></div><div><small>연속 작성</small><b class="orange">${pStreak()}일</b></div></div>
    <div class="small" style="margin:6px 0">날짜별 공부 시간</div><div class="ps-bars">${daily.map(x=>`<div title="${keyLabel(x.k)} ${fmtMin(x.min)}"><i style="height:${Math.max(2,x.min/mx*100)}%"></i><span>${+x.k.slice(8)}</span></div>`).join('')}</div>
    <div class="small" style="margin:14px 0 6px">과목별 공부 시간</div>${subs.length?subs.map(([s,m])=>`<div class="ps-sub"><span>${esc(s)}</span><div><i style="width:${m/smx*100}%;background:${pColor(s)}"></i></div><b>${fmtMin(m)}</b></div>`).join(''):'<div class="empty">타이머로 공부 시간을 기록하면 여기에 나와요</div>'}</div>
  <div class="auction-card"><div class="flex"><b>${ic('trophy')} 이번 주 공부 시간 TOP 5</b><span class="small">최근 7일 · 타이머 기록 기준</span></div>
    ${rank.slice(0,5).map((x,i)=>`<div class="rank${x.st.id===cu.id?' me':''}"><b>${i+1}</b><span class="rn">${esc(x.st.name)}${x.st.id===cu.id?' (나)':''}</span><div class="hb"><i style="width:${x.min/rank[0].min*100}%"></i></div><span>${fmtShort(x.min)}</span></div>`).join('')||'<div class="empty">아직 기록이 없어요</div>'}
    ${myRank>=5?`<div class="small" style="text-align:center;margin:6px 0">⋮</div><div class="rank me"><b>${myRank+1}</b><span class="rn">${esc(getMe().name)} (나)</span><div class="hb"><i style="width:${rank[myRank].min/rank[0].min*100}%"></i></div><span>${fmtShort(rank[myRank].min)}</span></div>`:''}</div>`}

/* ───── 관리자: 플래너 현황 ───── */
let aPlanDate=null;
function renderAPlanner(){const el=$('adminPlanner');if(!el)return;if(!aPlanDate)aPlanDate=kstKey();const k=aPlanDate,cfg=pCfg();
  const rows=DATA.students.map(st=>({st,s:(st.plannerDays||{})[k]||null}));const wrote=rows.filter(r=>r.s&&r.s.n).length,avg=rows.reduce((a,r)=>a+((r.s||{}).min||0),0)/(rows.length||1);
  el.innerHTML=`<div class="admin-section"><div class="flex"><b>${ic('calendar-check')} 함께온쌤 플래너 현황</b><div style="display:flex;gap:6px;align-items:center"><button class="btn btn-ghost btn-sm" onclick="aPlanDate=pKeyAdd(aPlanDate,-1);renderAPlanner()">${ic('chevron-left')}</button><input class="inp sm" type="date" value="${k}" style="width:150px" onchange="aPlanDate=this.value;renderAPlanner()"><button class="btn btn-ghost btn-sm" onclick="aPlanDate=pKeyAdd(aPlanDate,1);renderAPlanner()">${ic('chevron-right')}</button></div></div>
    <div class="pm-sum"><div><small>작성</small><b>${wrote}/${rows.length}명</b></div><div><small>평균 공부 시간</small><b>${fmtShort(avg)}</b></div><div><small>보상 받음</small><b>${rows.filter(r=>r.s&&r.s.rw).length}명</b></div></div>
    <div style="overflow-x:auto"><table class="table"><thead><tr><th>이름</th><th>계획</th><th>완료</th><th>공부 시간</th><th>보상</th><th></th></tr></thead><tbody>${rows.map(({st,s})=>`<tr><td>${esc(st.name)}</td>${s&&(s.n||s.min)?`<td>${s.n}개</td><td>${s.done}/${s.n}</td><td class="green">${fmtShort(s.min)}</td><td>${s.rw?'<span class="badge badge-active">✓</span>':'-'}</td><td><button class="btn btn-ghost btn-sm" onclick="viewAPlan('${jsq(st.id)}')">보기</button></td>`:'<td colspan="5" class="small">미작성</td>'}</tr>`).join('')}</tbody></table></div>
    <div id="aPlanDetail"></div></div>
  <div class="admin-section"><b>${ic('settings')} 플래너 보상 설정</b><div class="clean-form"><label>보상 포인트<input class="inp" type="number" id="pCfgPts" value="${cfg.points}" min="0" step="10"></label><label>최소 계획 수<input class="inp" type="number" id="pCfgMin" value="${cfg.minItems}" min="1"></label></div><button class="btn btn-primary btn-sm" onclick="savePCfg()">저장</button></div>`}
async function savePCfg(){const c={points:Math.max(0,parseInt($('pCfgPts').value)||0),minItems:Math.max(1,parseInt($('pCfgMin').value)||1)};if(!await dbUpdate({'pub/planner/config':c}))return;await pull();renderAPlanner();toast('플래너 보상 설정을 저장했어요')}
async function viewAPlan(sid){const el=$('aPlanDetail'),k=aPlanDate,st=DATA.students.find(x=>x.id===sid);el.innerHTML='<div class="empty">불러오는 중…</div>';let d;
  try{d=await api('planner/'+sid+'/'+k)||{}}catch(e){el.innerHTML='<div class="warn">불러오지 못했어요: '+esc(e.message)+'</div>';return}
  const items=Object.values(d.items||{}).sort((a,b)=>(a.start||'99').localeCompare(b.start||'99')||(a.at||0)-(b.at||0));
  const keep=PLAN,keepD=planDate;PLAN={[k]:d};const tt=pTimetable(k);PLAN=keep;planDate=keepD;
  el.innerHTML=`<div class="q-block" style="margin-top:12px"><div class="flex"><b>${esc(st.name)} · ${keyLabel(k)} 플래너</b><button class="btn btn-sm" onclick="$('aPlanDetail').innerHTML=''">닫기</button></div>
    ${d.goal?`<div class="small">목표 ${fmtMin(d.goal)}</div>`:''}
    <div style="overflow-x:auto"><table class="table"><thead><tr><th>과목</th><th>단원 · 할 일</th><th>시작</th><th>계획</th><th>실제</th><th>상태</th></tr></thead><tbody>${items.map(it=>`<tr><td><span class="pd-subj" style="background:${pColor(it.subj)}">${esc(it.subj||'기타')}</span></td><td>${esc(it.unit||'')}${it.unit&&it.task?' · ':''}${esc(it.task||'')}</td><td class="small">${esc(it.start||'-')}</td><td>${fmtMin(+it.plan||0)}</td><td class="green">${fmtMin(pMin(it.actSec))}</td><td>${it.movedTo?'<span class="orange">미룸</span>':it.done?'<span class="badge badge-active">완료</span>':'<span class="small">미완료</span>'}</td></tr>`).join('')||'<tr><td colspan="6" class="small">계획이 없어요</td></tr>'}</tbody></table></div>
    <div class="small" style="margin:8px 0 4px">타임테이블</div>${tt}
    ${d.memo?`<div class="pd-comment"><b>학생 회고</b><div>${esc(d.memo)}</div></div>`:''}
    <div style="margin-top:10px"><b class="small">선생님 코멘트</b><textarea class="inp" id="aPlanComment" rows="2" placeholder="학생 플래너에 보이는 코멘트">${esc(d.comment||'')}</textarea><button class="btn btn-primary btn-sm" style="margin-top:6px" onclick="saveAPlanComment('${jsq(sid)}')">코멘트 저장</button></div></div>`}
async function saveAPlanComment(sid){const v=$('aPlanComment').value.trim();if(!await dbUpdate({['planner/'+sid+'/'+aPlanDate+'/comment']:v||null}))return;toast('코멘트를 저장했어요')}

/* ───── 관리자: 학생 메뉴 숨기기 · 순서 ───── */
const S_TABS=[['home','홈'],['shop','상점'],['auction','경매'],['seat','자리'],['vocab','단어시험'],['pre','함께온쌤(영어)'],['premath','함께온쌤(수학)'],['math','수학시험'],['planner','함께온쌤 플래너'],['history','내역']];
const tabId=el=>((el.getAttribute('onclick')||'').match(/stab\('(\w+)'/)||[])[1];
function tabCfg(){const c=((DATA.ui||{}).tabs)||{},order=(c.order||[]).filter(id=>S_TABS.some(t=>t[0]===id));S_TABS.forEach(t=>{if(!order.includes(t[0]))order.push(t[0])});return{order,hidden:Object.assign({},c.hidden||{},{home:false})}}
/* 학생 화면에 적용: 순서대로 배치, 숨긴 탭은 감춤 */
function applyStudentTabs(){const nav=document.querySelector('#studentMain .tabs');if(!nav)return;const{order,hidden}=tabCfg(),tabs=[...nav.querySelectorAll('.tab')];
  order.forEach(id=>{const t=tabs.find(x=>tabId(x)===id);if(t)nav.appendChild(t)});
  tabs.forEach(t=>{t.style.display=hidden[tabId(t)]?'none':''});
  const act=nav.querySelector('.tab.active');if(act&&act.style.display==='none')stab('home',tabs.find(x=>tabId(x)==='home'))}
let aTabDraft=null;
function renderATabs(){const el=$('adminTabs');if(!el)return;if(!aTabDraft)aTabDraft=tabCfg();const{order,hidden}=aTabDraft;
  el.innerHTML=`<div class="admin-section"><b>${ic('settings')} 학생 메뉴 설정</b><div class="small" style="margin:6px 0 12px">쓰지 않는 메뉴는 숨기고, ↑↓로 순서를 바꾼 뒤 저장하세요. 학생 화면에 바로 적용돼요. (홈은 숨길 수 없어요)</div>
    <div class="tabset">${order.map((id,i)=>{const name=(S_TABS.find(t=>t[0]===id)||[])[1];return`<div class="tabset-row${hidden[id]?' off':''}"><span class="tabset-n">${i+1}</span><b>${esc(name)}</b>
      <div style="display:flex;gap:6px"><button class="btn btn-ghost btn-sm" ${i?'':'disabled'} onclick="moveATab(${i},-1)">${ic('arrow-up')}</button><button class="btn btn-ghost btn-sm" ${i<order.length-1?'':'disabled'} onclick="moveATab(${i},1)">${ic('arrow-down')}</button>
      <button class="btn btn-sm ${hidden[id]?'btn-ghost':'btn-success'}" ${id==='home'?'disabled':''} onclick="toggleATab('${id}')">${ic(hidden[id]?'eye-off':'eye')} ${hidden[id]?'숨김':'보임'}</button></div></div>`}).join('')}</div>
    <div style="display:flex;gap:8px;margin-top:12px"><button class="btn btn-ghost" onclick="aTabDraft=null;renderATabs()">되돌리기</button><button class="btn btn-primary" style="flex:1" onclick="saveATabs()">저장</button></div></div>`}
function moveATab(i,k){const o=aTabDraft.order;[o[i],o[i+k]]=[o[i+k],o[i]];renderATabs()}
function toggleATab(id){if(id==='home')return;aTabDraft.hidden[id]=!aTabDraft.hidden[id];renderATabs()}
async function saveATabs(){const hidden={};Object.entries(aTabDraft.hidden).forEach(([k,v])=>{if(v&&k!=='home')hidden[k]=true});
  if(!await dbUpdate({'pub/ui/tabs':{order:aTabDraft.order,hidden}}))return;await pull();aTabDraft=null;renderATabs();toast('학생 메뉴 설정을 저장했어요')}

/* ───── 시간표 블록 (하루 · 주간) ───── */
const hmToMin=s=>{const m=/^(\d{1,2}):(\d{2})$/.exec(s||'');return m?(+m[1])*60+(+m[2]):null};
const minToHm=m=>pad2(Math.floor(m/60)%24)+':'+pad2(m%60);
/* 다음 계획 시작 시각 = 가장 늦게 끝나는 계획 + 10분 (10분 단위), 없으면 19:00 */
function pNextStart(key){let end=null;pItems(key).filter(x=>!x.movedTo).forEach(x=>{const s=hmToMin(x.start);if(s!=null)end=Math.max(end||0,s+(+x.plan||0))});
  if(end==null)return'19:00';end=Math.ceil((end+10)/10)*10;return end>=24*60?'23:50':minToHm(end)}
/* 겹치는 블록은 옆으로 나란히 */
function pLanes(blocks){blocks.sort((a,b)=>a.s-b.s||b.e-a.e);const lanes=[];blocks.forEach(b=>{let i=lanes.findIndex(end=>end<=b.s);if(i<0){i=lanes.length;lanes.push(0)}lanes[i]=b.e;b.lane=i});
  blocks.forEach(b=>{b.lanes=Math.max(...blocks.filter(o=>o.s<b.e&&o.e>b.s).map(o=>o.lane))+1});return blocks}
function pSchedule(keys,opt){opt=opt||{};const cols=keys.map(k=>{const its=pItems(k).filter(x=>!x.movedTo);
    const bl=its.filter(x=>hmToMin(x.start)!=null).map(x=>{const s=hmToMin(x.start),e=s+Math.max(10,+x.plan||0);return{it:x,s,e}});return{k,bl:pLanes(bl),loose:its.filter(x=>hmToMin(x.start)==null)}});
  const all=cols.flatMap(c=>c.bl);if(!all.length&&opt.day)return'<div class="empty">시작 시각을 넣어 계획을 추가하면 여기에 시간표처럼 블록으로 보여요.</div>'+pLoose(cols[0]);
  let h0=all.length?Math.floor(Math.min(...all.map(b=>b.s))/60):17,h1=all.length?Math.ceil(Math.max(...all.map(b=>b.e))/60):22;if(h1-h0<3)h1=Math.min(24,h0+3);
  const PX=opt.day?1.25:0.85,H=(h1-h0)*60*PX,today=kstKey();
  const axis=`<div class="sc-axis" style="height:${H}px">${Array.from({length:h1-h0+1},(_,i)=>`<span style="top:${i*60*PX}px">${h0+i}:00</span>`).join('')}</div>`;
  const lines=Array.from({length:h1-h0},(_,i)=>`<i style="top:${i*60*PX}px"></i>`).join('');
  const colHTML=cols.map(c=>{const blocks=c.bl.map(b=>{const it=b.it,col=pColor(it.subj),top=(b.s-h0*60)*PX,ht=Math.max(22,(b.e-b.s)*PX-2),w=100/b.lanes,act=pMin(pLive(it)),pct=Math.min(100,act/Math.max(1,+it.plan||1)*100);
      return`<button class="sc-blk${it.done?' done':''}${ht<44?' tiny':''}" style="top:${top}px;height:${ht}px;left:calc(${b.lane*w}% + 2px);width:calc(${w}% - 4px);--c:${col}" onclick="${opt.day?`planEdit('${it.id}')`:`planGo('day','${c.k}')`}" title="${esc(minToHm(b.s)+'~'+minToHm(b.e)+' '+(it.subj||'')+' '+(it.unit||'')+' '+(it.task||''))}">
        <span class="sc-time">${minToHm(b.s)}~${minToHm(b.e)} <em>(${b.e-b.s}분)</em></span><b class="sc-subj">${it.done?'✓ ':''}${esc(it.subj||'기타')}</b>${ht>=60?`<span class="sc-task">${esc(it.unit||'')}${it.unit&&it.task?' · ':''}${esc(it.task||'')}</span>`:''}${act?`<span class="sc-act"><i style="width:${pct}%"></i></span>`:''}</button>`}).join('');
    return`<div class="sc-col${c.k===today?' today':''}" style="height:${H}px">${lines}${blocks}</div>`}).join('');
  const head=keys.length>1?`<div class="sc-head"><span></span>${cols.map(c=>{const s=pSum(c.k);return`<button class="${c.k===today?'today':''}" onclick="planGo('day','${c.k}')"><b>${keyLabel(c.k)}</b><small>${s.n?s.done+'/'+s.n+' · '+fmtShort(s.min):'계획 없음'}</small></button>`}).join('')}</div>`:'';
  return`<div class="sc-wrap${keys.length>1?' week':''}">${head}<div class="sc-body" style="--cols:${keys.length}">${axis}${colHTML}</div></div>`+(opt.day?pLoose(cols[0]):'')}
function pLoose(c){return c&&c.loose.length?`<div class="sc-loose"><small>시간 미정</small>${c.loose.map(it=>`<button style="--c:${pColor(it.subj)}" onclick="planEdit('${it.id}')">${esc(it.subj||'기타')} · ${esc(it.task||it.unit||'')} (${+it.plan||0}분)</button>`).join('')}</div>`:''}
/* 주간 시간표 (월~일) */
function renderPlanWeek(){const k=planDate,w=keyWeek(k),mon=pKeyAdd(k,-((w+6)%7)),keys=Array.from({length:7},(_,i)=>pKeyAdd(mon,i));
  let tot=0,done=0,n=0,plan=0;keys.forEach(x=>{const s=pSum(x);tot+=s.min;done+=s.done;n+=s.n;plan+=s.plan});
  $('s-planner').innerHTML=pSeg()+`<div class="auction-card"><div class="flex"><button class="btn btn-ghost btn-sm" onclick="planDate=pKeyAdd(planDate,-7);renderPlanWeek()">${ic('chevron-left')}</button>
    <div class="ac-title">${keyLabel(keys[0])} ~ ${keyLabel(keys[6])}</div><button class="btn btn-ghost btn-sm" onclick="planDate=pKeyAdd(planDate,7);renderPlanWeek()">${ic('chevron-right')}</button></div>
    <div class="pm-sum"><div><small>계획</small><b>${fmtShort(plan)}</b></div><div><small>실제 공부</small><b class="green">${fmtShort(tot)}</b></div><div><small>완료</small><b>${done}/${n}</b></div><div><small>완료율</small><b>${n?Math.round(done/n*100):0}%</b></div></div>
    <div class="small" style="margin:4px 0 8px">날짜나 블록을 누르면 그날 플래너로 가요.</div>${pSchedule(keys,{})}</div>`}
