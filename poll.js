/* 학생 화면 자동 새로고침(4초) */
function startPoll(){stopPoll();pollT=setInterval(async()=>{if(!cu||cu.role!=='student')return stopPoll();
  try{DATA=await fetchAll();norm()}catch(e){return}if(!getMe())return;
  const on=id=>$(id).classList.contains('active');
  if(on('s-auction')&&!(document.activeElement&&document.activeElement.tagName==='INPUT'))renderSAuc();renderNoticeBar();if(on('s-vocab')&&!currentQuiz&&!vocabLock)renderSVocab('main');if(on('s-pre')&&!currentQuiz&&!vocabLock)renderSVocab('pre');if(on('s-math')&&!currentMath&&!mathLock)renderSMath();if(on('s-premath')&&!currentPM&&!pmLock)renderSPreMath();
  applyStudentTabs();if(on('s-home')&&!(document.activeElement&&document.activeElement.id==='cleanBid'))renderHome();cleanAutoRefund();if(on('s-seat'))renderSSeat();$('studentPoints').textContent=getMe().points},4000)}
function stopPoll(){if(pollT){clearInterval(pollT);pollT=null}}
