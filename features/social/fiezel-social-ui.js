/**
 * FIEZEL Online Social, Friends, Leaderboard, Notifications & Class Invite UI
 * Extracted from app.js (Phase 1 Modularization) via self.__fzAppBridge.
 */
(function (root) {
  'use strict';

  const B = () => root.__fzAppBridge || {};
  const $ = (id) => B().$ ? B().$(id) : (typeof document !== 'undefined' ? document.getElementById(id) : null);
  const esc = (s) => B().esc ? B().esc(s) : String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[m]));
  const t = (...a) => B().t ? B().t(...a) : (typeof root.FiezelI18n?.t === 'function' ? root.FiezelI18n.t(...a) : String(a[1] || a[0] || ''));
  const card = (h, cls) => B().card ? B().card(h, cls) : String(h || '');
  const shell = (ti, h, cls) => B().shell ? B().shell(ti, h, cls) : String(h || '');
  const stat = (...a) => B().stat ? B().stat(...a) : '';
  const learnerName = () => B().learnerName ? B().learnerName() : '';
  const setLearnerName = (v) => B().setLearnerName ? B().setLearnerName(v) : false;
  const fzIcon = (...a) => B().fzIcon ? B().fzIcon(...a) : '';
  const gemsBalance = () => B().gemsBalance ? B().gemsBalance() : 0;
  const sanitizeProfileAvatarDataUrl = (u) => B().sanitizeProfileAvatarDataUrl ? B().sanitizeProfileAvatarDataUrl(u) : '';
  const displayLevel = (l) => B().displayLevel ? B().displayLevel(l) : String(l || '');
  const getActiveLevel = () => B().getActiveLevel ? B().getActiveLevel() : 1;
  const levelDescriptor = (l) => B().levelDescriptor ? B().levelDescriptor(l) : '';
  const save = () => B().save && B().save();
  const studyDayKey = (...a) => B().studyDayKey ? B().studyDayKey(...a) : '';
  const queueAccountCloudStateSync = (...a) => B().queueAccountCloudStateSync && B().queueAccountCloudStateSync(...a);
  const enhanceUI = () => B().enhanceUI && B().enhanceUI();
  const feedbackSoundsOn = () => B().feedbackSoundsOn ? B().feedbackSoundsOn() : false;
  const notificationPermission = () => B().notificationPermission ? B().notificationPermission() : 'default';
  const isTourActivelyLocking = () => B().isTourActivelyLocking ? B().isTourActivelyLocking() : false;
  const openApp = () => B().openApp ? B().openApp() : false;
  const openLiveVoiceStage = (...a) => B().openLiveVoiceStage ? B().openLiveVoiceStage(...a) : false;
  const isLocalTestServer = () => typeof root.isLocalTestServer === 'function' ? root.isLocalTestServer() : false;
  const showToast = (...a) => B().showToast && B().showToast(...a);
  const render = () => B().render && B().render();
  const pawReact = (...a) => B().pawReact && B().pawReact(...a);
  const go = (...a) => B().go ? B().go(...a) : false;
  const repaintQuietly = () => B().repaintQuietly && B().repaintQuietly();
  const latihan = () => B().latihan && B().latihan();
  const home = () => B().home && B().home();
  const localUsernameQuickProblem = (...a) => B().localUsernameQuickProblem ? B().localUsernameQuickProblem(...a) : null;
  const claimLearnerNameStrict = (...a) => B().claimLearnerNameStrict ? B().claimLearnerNameStrict(...a) : null;
  const attachGmailUsernameLiveChecker = (...a) => B().attachGmailUsernameLiveChecker && B().attachGmailUsernameLiveChecker(...a);
  const performFullFiezelLogout = () => B().performFullFiezelLogout ? B().performFullFiezelLogout() : Promise.resolve(false);
  const classroom = () => B().classroom && B().classroom();
  const checkPendingGemGrants = (...a) => B().checkPendingGemGrants ? B().checkPendingGemGrants(...a) : false;
  const showGemRewardModal = (...a) => B().showGemRewardModal && B().showGemRewardModal(...a);
  const checkDailyGemRewards = (...a) => B().checkDailyGemRewards ? B().checkDailyGemRewards(...a) : false;
  const pollOwnerMessages = (...a) => B().pollOwnerMessages ? B().pollOwnerMessages(...a) : Promise.resolve(false);
  const openOwnerMessageModal = (...a) => B().openOwnerMessageModal && B().openOwnerMessageModal(...a);
  const sendOwnerMessageReply = (...a) => B().sendOwnerMessageReply && B().sendOwnerMessageReply(...a);
  const markOwnerMessagesRead = (...a) => B().markOwnerMessagesRead && B().markOwnerMessagesRead(...a);
  const isVerifiedTeacher = () => B().isVerifiedTeacher ? B().isVerifiedTeacher() : false;
  const progress = () => B().progress && B().progress();
  const openSettings = () => B().openSettings && B().openSettings();
  const uiSfx = (...a) => B().uiSfx && B().uiSfx(...a);
  const openModal = (...a) => B().openModal && B().openModal(...a);
  const closeModalNow = () => B().closeModalNow ? B().closeModalNow() : false;
  const closeModal = () => B().closeModal ? B().closeModal() : false;
  const queueSocialEvidence = (...a) => B().queueSocialEvidence ? B().queueSocialEvidence(...a) : null;
  const dailySessionDone = () => B().dailySessionDone ? B().dailySessionDone() : false;
  const accountCore = () => B().accountCore ? B().accountCore() : null;
  const sideStateKey = (k) => B().sideStateKey ? B().sideStateKey(k) : k;

/* FIEZEL ONLINE / SOSIAL (frontend SLOT 7) — view 'online', evidence outbox, sorakan. */
/*                                                                                    */
/* Kontrak keras blok ini:                                                            */
/*   1. Inti jaringan/outbox hidup di features/social/fiezel-social.js               */
/*      (self.FiezelSocial) — blok ini HANYA UI + kait bukti. Modul yang belum tiba   */
/*      atau gagal dimuat membuat seluruh fitur diam, bukan membuat aplikasi patah.   */
/*   2. Fail-closed & jujur: flag server mati → "fitur online belum aktif"; offline   */
/*      → "kamu sedang offline". Kedua keadaan itu KARTU, bukan error screen.        */
/*   3. Nol teks bebas: yang terkirim hanya handle, enum stiker, enum bukti, count,   */
/*      dan tanggal granularitas HARI (WIB). Sorakan = 6 stiker enum, tanpa balasan.  */
/*   4. Bunyi lewat gerbang feedbackSounds, gerak maskot lewat pawReact yang sudah    */
/*      menghormati reduced-motion — tidak ada gerbang baru yang bisa berbeda.        */
function onlineTabs(){return [['profil',FiezelI18n.t('social.tab-profile')],['teman',FiezelI18n.t('social.tab-friends')],['papan',FiezelI18n.t('social.tab-leaderboard')]]}
/* Lencana angka permintaan teman pada TAB Teman (spec owner: badge bila ada yang belum
   diproses). Dirender sinkron dengan angka cache; penyegarannya lewat refreshFriendRequestCount. */
function onlineTemanTabLabel(label){
  return `${esc(label)}<span class="social-badge fz3-tab-badge hidden" id="fz3TemanBadge" aria-hidden="true"></span>`;
}
function storeSocialInvite(code,expiresDay){
  try{
    if(!code){localStorage.removeItem('fiezel-social-invite-last-v1');return}
    const ob={code:String(code),expiresDay:String(expiresDay||''),savedAt:Date.now()};
    localStorage.setItem('fiezel-social-invite-last-v1',JSON.stringify(ob));
  }catch(_){}
}
window.storeSocialInvite=storeSocialInvite;
function getStoredSocialInvite(){
  try{
    const raw=localStorage.getItem('fiezel-social-invite-last-v1');
    if(!raw)return null;
    const ob=JSON.parse(raw);
    if(ob&&ob.code)return {code:String(ob.code),expiresDay:String(ob.expiresDay||'')};
  }catch(_){}
  return null;
}
window.getStoredSocialInvite=getStoredSocialInvite;
let onlineTab='profil',onlineBoardTab='universal',onlineSeq=0;
let socialInviteLast=getStoredSocialInvite(),socialSummaryCache=null,socialSummaryAt=0;
function socialCore(){try{return self.FiezelSocial||null}catch(_){return null}}
// Momen mikro sosial: SATU bunyi (gerbang feedbackSounds) + SATU reaksi maskot (gerbang
// reduced-motion di pawReact). Tidak menumpuk dengan celebrate() — sorakan bukan prestasi belajar.
function socialMicroMoment(kind){try{if(feedbackSoundsOn())uiSfx(kind==='cheer'?'xp_gain':'notif_achievement')}catch(_){}try{pawReact('reward',{kind:kind||'social'})}catch(_){}}
function openOnlineView(){closeModal();go('online')}
window.openOnlineView=openOnlineView;
let _socialProbeFlagCache=null;
let _socialTemanHtmlCache='',_socialTemanCacheAt=0;
let _socialBoardFriendsCache=null,_socialBoardFriendsAt=0;
let _socialBoardLeagueCache=null,_socialBoardLeagueAt=0;
let _socialWarmupInFlight=null;

function instantBoardSkeletonMarkup(){
  return socialBoardTabsMarkup()+card(`<div class="fz-board-instant-skeleton"><div class="fz-board-skel-line"></div><div class="fz-board-skel-line"></div><div class="fz-board-skel-line"></div></div>`,'social-card');
}

function getCachedSocialPapanSyncMarkup(){
  const core=socialCore();
  if(onlineBoardTab==='universal'){
    return universalLeaderboardCache?renderUniversalBoardFromData(universalLeaderboardCache):'';
  }
  if(!core)return '';
  if(onlineBoardTab==='liga'&&_socialBoardLeagueCache){
    return renderLeagueBoardFromRes(core,_socialBoardLeagueCache);
  }
  if(onlineBoardTab==='teman'&&_socialBoardFriendsCache){
    return renderFriendsBoardFromRes(core,_socialBoardFriendsCache);
  }
  return '';
}

function warmOnlineTabsInBackground(){
  if(_socialWarmupInFlight||isVerifiedTeacher())return _socialWarmupInFlight;
  if(typeof navigator!=='undefined'&&navigator.onLine===false)return null;
  const core=socialCore();
  _socialWarmupInFlight=(async()=>{
    try{
      if(!universalLeaderboardCache||Date.now()-B().getUniversalLeaderboardLastSyncAt()>45000){
        syncAndCheckUniversalLeaderboard({force:false,allowLocalFallback:true,triggerNotif:false}).catch(()=>{});
      }
      if(!core)return;
      const [flagRes]=await Promise.all([
        _socialProbeFlagCache?Promise.resolve(_socialProbeFlagCache):core.probeFlag().catch(()=>'off'),
        core.ensureAnon().catch(()=>false)
      ]);
      _socialProbeFlagCache=flagRes;
      if(flagRes!=='on')return;
      const now=Date.now();
      await Promise.allSettled([
        (!_socialBoardFriendsCache||now-_socialBoardFriendsAt>45000)
          ? core.api.boardFriends().then(r=>{if(r){_socialBoardFriendsCache=r;_socialBoardFriendsAt=Date.now()}})
          : Promise.resolve(),
        (!_socialBoardLeagueCache||now-_socialBoardLeagueAt>45000)
          ? core.api.boardLeague().then(r=>{if(r){_socialBoardLeagueCache=r;_socialBoardLeagueAt=Date.now()}})
          : Promise.resolve(),
        (!_socialTemanHtmlCache||now-_socialTemanCacheAt>30000)
          ? socialTemanMarkup(core).then(h=>{if(h){_socialTemanHtmlCache=h;_socialTemanCacheAt=Date.now()}})
          : Promise.resolve()
      ]);
    }catch(_){
    }finally{
      _socialWarmupInFlight=null;
    }
  })();
  return _socialWarmupInFlight;
}

window.switchOnlineTab=id=>{
  if(!onlineTabs().some(([t])=>t===id))return;
  onlineTab=id;
  const root=$('onlineRoot');
  if(root&&(B().getState().view==='online'||B().getState().view==='profile')){
    document.querySelectorAll('.profile-tabs .progress-tab').forEach(b=>{
      const on=b.getAttribute('onclick')?.includes(`'${id}'`);
      b.classList.toggle('active',on);
      b.setAttribute('aria-selected',on?'true':'false')
    });
    if(id==='teman'){
      if(_socialTemanHtmlCache){
        root.innerHTML=_socialTemanHtmlCache;
        requestAnimationFrame(()=>{try{enhanceUI()}catch(_){}});
        if(Date.now()-_socialTemanCacheAt<=30000)return;
      }else{
        root.innerHTML=`<div class="fz-board-instant-skeleton"><div class="fz-board-skel-line"></div><div class="fz-board-skel-line"></div><div class="fz-board-skel-line"></div></div>`;
      }
    }else if(id==='papan'){
      const cachedBoard=getCachedSocialPapanSyncMarkup();
      if(cachedBoard){
        root.innerHTML=cachedBoard;
        requestAnimationFrame(()=>{try{enhanceUI()}catch(_){}});
        warmOnlineTabsInBackground();
        const fresh=(onlineBoardTab==='universal'&&Date.now()-B().getUniversalLeaderboardLastSyncAt()<=45000)||
          (onlineBoardTab==='teman'&&Date.now()-_socialBoardFriendsAt<=45000)||
          (onlineBoardTab==='liga'&&Date.now()-_socialBoardLeagueAt<=45000);
        if(fresh)return;
      }else{
        root.innerHTML=instantBoardSkeletonMarkup();
      }
    }
    renderOnlineTab();
    return;
  }
  render();
};
window.switchOnlineBoard=id=>{
  onlineBoardTab=(id==='liga'||id==='teman')?id:'universal';
  const root=$('onlineRoot');
  if(root&&(B().getState().view==='online'||B().getState().view==='profile')){
    const cachedBoard=getCachedSocialPapanSyncMarkup();
    if(cachedBoard){
      root.innerHTML=cachedBoard;
      requestAnimationFrame(()=>{try{enhanceUI()}catch(_){}});
      const fresh=(onlineBoardTab==='universal'&&Date.now()-B().getUniversalLeaderboardLastSyncAt()<=45000)||
        (onlineBoardTab==='teman'&&Date.now()-_socialBoardFriendsAt<=45000)||
        (onlineBoardTab==='liga'&&Date.now()-_socialBoardLeagueAt<=45000);
      warmOnlineTabsInBackground();
      if(fresh)return;
    }else{
      root.innerHTML=instantBoardSkeletonMarkup();
    }
    renderOnlineTab();
    return;
  }
  render();
};
window.toggleCardCollapse=function(cardId){
  try{if(feedbackSoundsOn())uiSfx('click')}catch(_){}
  const card=document.getElementById(cardId);
  if(card){card.classList.toggle('is-collapsed')}
};
window.selectDailyGoal=function(el,minutes){
  try{if(feedbackSoundsOn())uiSfx('click')}catch(_){}
  document.querySelectorAll('#profileGoalPills .goal-pill-btn').forEach(b=>b.classList.remove('active'));
  if(el)el.classList.add('active');
  const sumPill=document.getElementById('pillTargetSummary');
  if(sumPill)sumPill.textContent=`${minutes} Mnt · 19:00 WIB`;
  try{B().getState().preferences={...(B().getState().preferences||{}),dailyGoalMinutes:Number(minutes)||15};save()}catch(_){}
};
window.toggleReminder=function(checkbox){
  const on=!!(checkbox&&checkbox.checked);
  try{if(feedbackSoundsOn())uiSfx(on?'notif_achievement':'click')}catch(_){}
  try{B().getState().preferences={...(B().getState().preferences||{}),dailyReminder:on};save()}catch(_){}
  const t=(k,f)=>{const v=FiezelI18n.t(k);return(v===k||!v)?f:v};
  showToast(on?t('profile.reminder-on','Pengingat harian aktif (19:00 WIB)'):t('profile.reminder-off','Pengingat harian dinonaktifkan'),'success');
};
window.setAudioSpeed=function(btn,speedStr){
  try{if(feedbackSoundsOn())uiSfx('click')}catch(_){}
  document.querySelectorAll('#profileAudioSpeedPills .speed-btn').forEach(b=>b.classList.remove('active'));
  if(btn)btn.classList.add('active');
  const sumPill=document.getElementById('pillAudioSummary');
  const chimeOn=feedbackSoundsOn()?'Chime Aktif':'Chime Nonaktif';
  if(sumPill)sumPill.textContent=`${speedStr} · ${chimeOn}`;
  const rate=parseFloat(speedStr)||1.0;
  try{
    B().getState().preferences={...(B().getState().preferences||{}),speechRate:rate};
    if(typeof B().getState().speechRate!=='undefined')B().getState().speechRate=rate;
    save();
  }catch(_){}
  const t=(k,f)=>{const v=FiezelI18n.t(k);return(v===k||!v)?f:v};
  showToast(t('profile.speed-set','Kecepatan audio diatur')+' '+speedStr,'success');
};
window.toggleSoundFx=function(checkbox){
  const on=!!(checkbox&&checkbox.checked);
  try{B().getState().preferences={...(B().getState().preferences||{}),feedbackSounds:on};save()}catch(_){}
  if(on){try{uiSfx('notif_achievement')}catch(_){}}
  const sumPill=document.getElementById('pillAudioSummary');
  const speedPill=document.querySelector('#profileAudioSpeedPills .speed-btn.active');
  const spd=speedPill?speedPill.textContent:'1.0x';
  if(sumPill)sumPill.textContent=`${spd} · ${on?'Chime Aktif':'Chime Nonaktif'}`;
  const t=(k,f)=>{const v=FiezelI18n.t(k);return(v===k||!v)?f:v};
  showToast(on?t('profile.chime-on','Efek audio haptik diaktifkan'):t('profile.chime-off','Efek audio haptik dimatikan'),'success');
};
window.toggleAutoAudio=function(checkbox){
  const on=!!(checkbox&&checkbox.checked);
  try{if(feedbackSoundsOn())uiSfx(on?'notif_achievement':'click')}catch(_){}
  try{B().getState().preferences={...(B().getState().preferences||{}),autoAudio:on};save()}catch(_){}
  const t=(k,f)=>{const v=FiezelI18n.t(k);return(v===k||!v)?f:v};
  showToast(on?t('profile.auto-audio-on','Putar audio soal otomatis aktif'):t('profile.auto-audio-off','Putar audio soal otomatis dimatikan'),'success');
};
window.editProfileName=function(){
  try{if(feedbackSoundsOn())uiSfx('click')}catch(_){}
  const t=(k,f)=>{const v=FiezelI18n.t(k);return(v===k||!v)?f:v};
  const current=learnerName();
  const bodyHtml=`
    <div class="modal-mark">PROFIL</div>
    <h2>${t('profile.edit-btn','Edit Profile Name')}</h2>
    <p class="muted" style="margin-bottom:14px;">${t('profile.prompt-name','Enter your unique username:')}</p>
    <div style="display:flex;flex-direction:column;gap:8px;width:100%;">
      <input type="text" id="editProfileNameInput" class="fz-plain" value="${esc(current)}" maxlength="24" autocomplete="off"
        style="width:100%;box-sizing:border-box;padding:12px 14px;border:2px solid #CBD5E1 !important;border-radius:12px;font-size:15px;font-weight:700;color:#0F172A !important;-webkit-text-fill-color:#0F172A !important;background:#FFFFFF !important;outline:none;"
        onkeydown="if(event.key==='Enter'){event.preventDefault();document.getElementById('btnEditProfileSave')?.click()}" />
      <div id="editProfileNameStatus" class="fz-uname-status" style="display:none;"></div>
      <div id="editProfileNameErr" class="fz-uname-error" style="display:none;"></div>
      <div id="editProfileNameSuggest" class="fz-uname-suggest-row" style="display:none;"></div>
      <div class="modal-actions" style="display:flex;gap:8px;margin-top:6px;">
        <button class="secondary" type="button" onclick="closeModal()" style="flex:1;">${t('profile.modal-cancel','Cancel')}</button>
        <button class="primary" type="button" id="btnEditProfileSave" style="flex:1;">${t('profile.modal-save','Save')}</button>
      </div>
    </div>
  `;
  openModal(bodyHtml);
  setTimeout(()=>{
    const input=document.getElementById('editProfileNameInput');
    const statusEl=document.getElementById('editProfileNameStatus');
    const errEl=document.getElementById('editProfileNameErr');
    const suggestEl=document.getElementById('editProfileNameSuggest');
    const saveBtn=document.getElementById('btnEditProfileSave');
    if(input){input.focus();input.select()}
    const helper=attachGmailUsernameLiveChecker({
      inputEl:input,
      statusEl,
      errorEl:errEl,
      suggestEl,
      submitBtn:saveBtn,
      currentOwnedName:current
    });
    if(saveBtn){
      saveBtn.onclick=async()=>{
        const nextVal=(input?input.value:'').trim();
        if(!nextVal){
          if(errEl){errEl.textContent=t('profile.name-empty','Username cannot be empty');errEl.style.display='block'}
          return;
        }
        if(nextVal.toLowerCase()===current.toLowerCase()&&nextVal===current){closeModal();return}
        saveBtn.disabled=true;
        saveBtn.textContent=t('onboarding.checking','Checking...');
        const claimRes=await claimLearnerNameStrict(nextVal);
        if(!claimRes.ok){
          if(statusEl)statusEl.style.display='none';
          if(errEl){errEl.textContent=claimRes.message||FiezelI18n.t('social.error-handle-taken');errEl.style.display='block'}
          helper?.renderChips?.(claimRes.suggestions);
          saveBtn.disabled=false;
          saveBtn.textContent=t('profile.modal-save','Save');
          input?.focus();
          return;
        }
        setLearnerName(claimRes.displayName||nextVal);
        closeModal();
        try{if(feedbackSoundsOn())uiSfx('notif_achievement')}catch(_){}
        showToast(t('profile.name-updated','Profile name updated!'),'success');
        render();
      };
    }
  },50);
};

window.openProfileLogoutModal=function(){
  try{if(feedbackSoundsOn())uiSfx('click')}catch(_){}
  const t=(k,f)=>{const v=FiezelI18n.t(k);return(v===k||!v)?f:v};
  const bodyHtml=`
    <div class="modal-mark">SESI AKUN</div>
    <h2>${FiezelI18n.t('profile.logout-device','Keluar dari Perangkat Ini')}</h2>
    <p class="muted" style="margin-bottom:16px;">${FiezelI18n.t('profile.logout-confirm','Keluar dari sesi ini? Progres belajarmu tetap tersimpan aman di cloud.')}</p>
    <div class="modal-actions" style="display:flex;gap:8px;">
      <button class="secondary" type="button" id="btnLogoutCancel" onclick="closeModal()" style="flex:1;">${t('profile.modal-cancel','Batal')}</button>
      <button class="primary danger" type="button" id="btnLogoutConfirm" style="flex:1;background:#EF4444;border-color:#DC2626;color:#FFF;">${FiezelI18n.t('profile.logout-device','Keluar')}</button>
    </div>
  `;
  openModal(bodyHtml);
  setTimeout(()=>{
    const confirmBtn=document.getElementById('btnLogoutConfirm');
    if(confirmBtn){
      confirmBtn.onclick=async()=>{
        confirmBtn.disabled=true;
        try{if(feedbackSoundsOn())uiSfx('click')}catch(_){}
        await performFullFiezelLogout();
      };
    }
  },50);
};
function cropImageFileToAvatarDataUrl(file){
  return new Promise((resolve,reject)=>{
    if(!file||!String(file.type||'').startsWith('image/')){reject(new Error('invalid_image'));return;}
    const reader=new FileReader();
    reader.onerror=()=>reject(new Error('read_failed'));
    reader.onload=()=>{
      const img=new Image();
      img.onerror=()=>reject(new Error('decode_failed'));
      img.onload=()=>{
        try{
          const side=Math.min(img.naturalWidth||img.width||192,img.naturalHeight||img.height||192);
          const sx=Math.max(0,Math.floor(((img.naturalWidth||img.width)-side)/2));
          const sy=Math.max(0,Math.floor(((img.naturalHeight||img.height)-side)/2));
          const canvas=document.createElement('canvas');
          canvas.width=192;canvas.height=192;
          const ctx=canvas.getContext('2d');
          ctx.fillStyle='#FAF9F6';
          ctx.fillRect(0,0,192,192);
          ctx.drawImage(img,sx,sy,side,side,0,0,192,192);
          let dataUrl=canvas.toDataURL('image/webp',0.84);
          if(!dataUrl.startsWith('data:image/webp')||dataUrl.length>150000){
            dataUrl=canvas.toDataURL('image/jpeg',0.82);
          }
          const clean=sanitizeProfileAvatarDataUrl(dataUrl);
          if(!clean){reject(new Error('encode_failed'));return;}
          resolve(clean);
        }catch(err){reject(err);}
      };
      img.src=String(reader.result||'');
    };
    reader.readAsDataURL(file);
  });
}

window.openProfileAvatarPicker=function(){
  let input=document.getElementById('fzProfileAvatarFileInput');
  if(!input){
    input=document.createElement('input');
    input.type='file';
    input.id='fzProfileAvatarFileInput';
    input.accept='image/png,image/jpeg,image/webp,image/*';
    input.style.display='none';
    document.body.appendChild(input);
  }
  input.value='';
  input.onchange=async(ev)=>{
    const file=ev?.target?.files?.[0];
    if(!file)return;
    try{
      const dataUrl=await cropImageFileToAvatarDataUrl(file);
      B().getState().profileAvatar=dataUrl;
      B().getState().profileAvatarAt=Date.now();
      save();
      try{if(typeof queueAccountCloudStateSync==='function')queueAccountCloudStateSync(200,{pullFirst:false})}catch(_){}
      closeModal();
      try{if(feedbackSoundsOn())uiSfx('notif_achievement')}catch(_){}
      showToast('Foto profil berhasil diperbarui!','success');
      render();
    }catch(_){
      showToast('Gambar belum bisa diproses. Gunakan format JPG, PNG, atau WebP.');
    }
  };
  input.click();
};

window.removeProfileAvatar=function(){
  B().getState().profileAvatar='';
  B().getState().profileAvatarAt=Date.now();
  save();
  try{if(typeof queueAccountCloudStateSync==='function')queueAccountCloudStateSync(200,{pullFirst:false})}catch(_){}
  closeModal();
  showToast('Foto profil dihapus.');
  render();
};

window.openProfileAvatarSheet=function(){
  try{if(feedbackSoundsOn())uiSfx('click')}catch(_){}
  const curAv=sanitizeProfileAvatarDataUrl(B().getState()?.profileAvatar||'');
  const nm=learnerName()||'FZ';
  const pts=nm.trim().split(/\s+/).filter(Boolean);
  const ini=(pts.length>=2?(pts[0][0]+pts[pts.length-1][0]):nm.slice(0,2)).toUpperCase();
  const inProfile=B().getState().view==='online'||B().getState().view==='profile';
  const html=`<div class="fzc-avatar-sheet" data-testid="profile-avatar-sheet">
    <div class="modal-mark">${fzIcon('camera',15)} FOTO PROFIL</div>
    <div class="fzc-avatar-sheet-preview">
      ${curAv?`<img src="${curAv}" alt="" class="fzc-avatar-sheet-img">`:`<span class="fzc-avatar-sheet-ini">${esc(ini)}</span>`}
    </div>
    <h2 style="margin:6px 0 4px;font-size:18px;font-weight:800;color:#161618;">${esc(nm)}</h2>
    <p class="muted" style="margin:0 0 14px;font-size:12.5px;">Pasang foto profilmu agar tersimpan rapi di akun FIEZEL.</p>
    <div class="fzc-avatar-sheet-actions">
      <button type="button" class="primary" id="btnUploadProfilePhoto" onclick="openProfileAvatarPicker()">${fzIcon('camera',16)} ${curAv?'Ganti Foto Profil':'Unggah Foto Profil'}</button>
      ${curAv?`<button type="button" class="secondary" id="btnRemoveProfilePhoto" onclick="removeProfileAvatar()">Hapus Foto</button>`:''}
      ${!inProfile?`<button type="button" class="secondary" id="btnGoFullProfile" onclick="closeModal();go('online');">Buka Halaman Profil Lengkap →</button>`:`<button type="button" class="secondary" onclick="closeModal()">Tutup</button>`}
    </div>
  </div>`;
  openModal(html);
};

window.onTopbarAvatarTap=function(){
  if(B().getState().view==='online'||B().getState().view==='profile'){
    window.openProfileAvatarSheet();
    return;
  }
  window.openProfileAvatarSheet();
};

function tactileProfileCockpitMarkup(opts={}){
  const t=(k,f)=>{const v=FiezelI18n.t(k);return(v===k||!v)?f:v};
  const rawName=learnerName();
  const acc=self.FiezelAccount?.getAccount?.()||self.FiezelAccount?.state?.();
  const accHandle=acc?.handle||'';
  const googleEmail=(typeof self.FiezelGoogle!=='undefined'&&self.FiezelGoogle?.rememberedEmail)?self.FiezelGoogle.rememberedEmail():'';
  const emailPrefix=(googleEmail?googleEmail.split('@')[0].toLowerCase():'');

  let name=(rawName && rawName.toLowerCase()!=='murid' && rawName!==B().getFallbackLearnerName())?rawName:'';
  if(!name){
    try{
      const onbName=self.FiezelOnboarding?.storedName?.()||localStorage.getItem('fz_user_name');
      if(onbName && onbName.toLowerCase()!=='murid' && onbName!==B().getFallbackLearnerName()) name=onbName;
    }catch(_){}
  }
  if(!name&&acc?.teacherName)name=acc.teacherName;
  if(!name&&accHandle)name=accHandle;
  if(!name&&emailPrefix)name=emailPrefix;
  if(!name)name=t('common.sapaan-netral','Murid');

  const handle=effectiveLearnerSocialHandle();

  const initials=(()=>{
    const parts=String(name||'').trim().split(/\s+/).filter(Boolean);
    if(parts.length===0)return 'MU';
    if(parts.length===1)return parts[0].slice(0,2).toUpperCase();
    return (parts[0][0]+parts[parts.length-1][0]).toUpperCase();
  })();
  const level=getActiveLevel()||'A1';
  const streak=Number(B().getState().streak)||0;
  const xp=Number(B().getState().xp)||0;
  const timeMins=(Array.isArray(B().getState().history)&&B().getState().history.length>0)?Math.max(1,Math.round(B().getState().history.length*1.5)):(Number(B().getState().totalAnswered)>0?Math.max(1,Math.round(Number(B().getState().totalAnswered)*1.5)):0);
  const timeLabel=timeMins>0?(timeMins+'m'):'0m';
  const studentId=B().getState().ownerUuid?('FZ-STU-'+B().getState().ownerUuid.replace(/[^a-zA-Z0-9]/g,'').slice(0,4).toUpperCase()):(handle?('FZ-'+handle.replace(/[^a-zA-Z0-9]/g,'').slice(0,6).toUpperCase()):'FZ-MURID');
  const flagStatus=opts.flag||'on';
  const isOffNet=typeof navigator!=='undefined'&&navigator.onLine===false;
  let syncStatusText=t('profile.sync-realtime','Tersinkronisasi Real-Time ke Cloud');
  let syncDotColor='#10B981';
  if(isOffNet){
    syncStatusText=t('profile.offline-status','Kamu sedang offline · Mode belajar mandiri aktif');
    syncDotColor='#F59E0B';
  } else if(flagStatus==='off'){
    syncStatusText=t('profile.flag-off-status','Fitur online belum aktif · Progres tersimpan lokal');
    syncDotColor='#64748B';
  }
  const dailyGoal=Number(B().getState().preferences?.dailyGoalMinutes||15);
  const reminderOn=B().getState().preferences?.dailyReminder!==false;
  const currentSpeed=(B().getState().preferences?.speechRate||B().getState().speechRate||1.0);
  const chimeOn=feedbackSoundsOn();
  const autoAudioOn=B().getState().preferences?.autoAudio!==false;

  return `<div id="viewProfile" style="display:flex;flex-direction:column;gap:14px;width:100%;">
    <!-- 1. Hero Identity Card -->
    <div class="profile-hero-card">
      <div class="profile-user-top">
        <button type="button" class="profile-avatar-wrap profile-avatar-btn" id="profileAvatarTrigger" onclick="openProfileAvatarSheet()" aria-label="Ubah Foto Profil" title="Ubah Foto Profil" data-testid="profile-avatar-upload-btn">
          <div class="profile-avatar-tactile">${sanitizeProfileAvatarDataUrl(B().getState()?.profileAvatar||'')?`<img src="${sanitizeProfileAvatarDataUrl(B().getState().profileAvatar)}" alt="" class="profile-avatar-img">`:esc(initials)}</div>
          <span class="profile-avatar-cam-badge" aria-hidden="true">${fzIcon('camera',12)}</span>
          <div class="profile-status-dot" title="${t('profile.active-study','Aktif Belajar')}"></div>
        </button>
        <div class="profile-user-info">
          <div class="profile-name-row">
            <div class="profile-fullname">${esc(name)}</div>
            <button class="profile-btn-edit" type="button" onclick="editProfileName()">${t('profile.edit-btn','Ubah')} ${fzIcon('edit',13)}</button>
            <button class="profile-btn-edit" type="button" onclick="openProfileAvatarSheet()" data-testid="profile-photo-btn">${fzIcon('camera',13)} Foto</button>
          </div>
          <div class="profile-handle">@${esc(handle)}</div>
          <div class="profile-badges-row">
            <span class="profile-level-chip">${t('profile.level-prefix','Level')} ${esc(displayLevel(level))} ${esc(levelDescriptor(level))}</span>
            <span class="profile-status-chip">${t('profile.status-independent','Pelajar Mandiri')}</span>
          </div>
        </div>
      </div>

      <!-- 3-Stat Tactile Blocks -->
      <div class="profile-stats-grid">
        <div class="profile-stat-box" onclick="if(feedbackSoundsOn())uiSfx('click')">
          <div class="profile-stat-val"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="#EA580C" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:-2px;"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 17c1.38 0 2.5-1.12 2.5-2.5 0-1.63-1.04-2.84-2-4.1-.96 1.26-2 2.47-2 4.1z"/><path d="M12 2c1 3 4 5.5 4 10a6 6 0 0 1-12 0c0-4.5 3-7 4-10 1 2 2 3.5 4 0z"/></svg> ${streak}</div>
          <div class="profile-stat-lbl">${t('profile.streak-label','Hari Streak')}</div>
        </div>
        <div class="profile-stat-box" onclick="if(feedbackSoundsOn())uiSfx('click');go('progress')">
          <div class="profile-stat-val"><svg viewBox="0 0 24 24" width="15" height="15" fill="#38BDF8" stroke="#0284C7" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:-2px;"><polygon points="6 3 18 3 22 9 12 22 2 9"/></svg> ${gemsBalance()}</div>
          <div class="profile-stat-lbl">${t('progress.stat-gem','Gem Diamond')}</div>
        </div>
        <div class="profile-stat-box" onclick="if(feedbackSoundsOn())uiSfx('click')">
          <div class="profile-stat-val"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="#0284C7" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:-2px;"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 15"/></svg> ${timeLabel}</div>
          <div class="profile-stat-lbl">${t('profile.practice-time','Waktu Latihan')}</div>
        </div>
      </div>
    </div>

    <!-- 1b. Slot Online & Teman (Dipindahkan ke Panel Profil, Minimalis & Mudah Dijangkau) -->
    <div class="profile-section-card profile-social-card" id="cardOnlineTeman">
      <div class="section-card-header" style="flex-direction:row;justify-content:space-between;align-items:center;cursor:default;">
        <div class="header-text-group">
          <div class="section-card-title" style="display:flex;align-items:center;gap:6px;font-size:14px;font-weight:800;color:#0F172A;">
            <i data-lucide="users" style="width:17px;height:17px;color:#0284C7;"></i>
            <span>${t('social2.panel-title','Online & Teman')}</span>
          </div>
        </div>
        <div class="profile-online-badge-pill" style="display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:700;padding:2px 8px;border-radius:99px;background:#ECFDF5;color:#059669;border:1px solid #A7F3D0;">
          <span style="display:inline-block;width:6px;height:6px;border-radius:50%;background:#10B981;"></span>
          <span>${t('profile.online-status-badge','Online')}</span>
        </div>
      </div>
      <div class="section-card-body" style="display:flex;flex-direction:column;gap:10px;">
        <div class="profile-id-tactile-row" style="display:flex;align-items:center;justify-content:space-between;padding:8px 12px;background:#F8FAFC;border:1.5px solid #E2E8F0;border-radius:12px;gap:8px;">
          <div style="display:flex;flex-direction:column;min-width:0;">
            <span style="font-size:10px;font-weight:700;color:#64748B;letter-spacing:0.04em;text-transform:uppercase;">${t('profile.your-id','ID Kamu')}</span>
            <span class="fz2-myid" data-testid="my-social-id" style="font-size:13.5px;font-weight:800;color:#0F172A;font-family:monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">@${esc(handle||'murid')}</span>
          </div>
          <div style="display:flex;gap:6px;flex-shrink:0;">
            <button class="btn-copy-code" type="button" onclick="socialCopyId()" data-testid="copy-id-btn" title="${t('profile.copy-btn','Salin')}" style="padding:6px 10px;font-size:11px;font-weight:700;border-radius:8px;">
              <i data-lucide="copy" style="width:12px;height:12px;vertical-align:-1px;margin-right:2px;"></i> ${t('profile.copy-btn','Salin')}
            </button>
            <button class="btn-copy-code" type="button" onclick="openProfileQr()" data-testid="show-qr-btn" title="${t('profile.qr-btn','QR')}" style="padding:6px 10px;font-size:11px;font-weight:700;border-radius:8px;background:#F0FDF4;color:#166534;border-color:#BBF7D0;">
              <i data-lucide="qr-code" style="width:12px;height:12px;vertical-align:-1px;margin-right:2px;"></i> ${t('profile.qr-btn','QR')}
            </button>
          </div>
        </div>

        ${B().getSocialRequestCount()>0?`
        <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 12px;background:#FEF2F2;border:1.5px solid #FECACA;border-radius:12px;">
          <span style="font-size:11.5px;font-weight:700;color:#DC2626;display:flex;align-items:center;gap:6px;">
            <i data-lucide="bell" style="width:14px;height:14px;"></i> ${B().getSocialRequestCount()} ${t('profile.requests-count','Permintaan Teman Baru')}
          </span>
          <button type="button" onclick="openFriendConnectModal('requests')" style="font-size:11px;font-weight:800;padding:4px 10px;border-radius:8px;background:#DC2626;color:#FFF;border:none;cursor:pointer;">${t('profile.btn-view-requests','Lihat')}</button>
        </div>`:''}

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <button class="profile-action-btn secondary" type="button" onclick="openFriendConnectModal('invite')" style="padding:9px 8px;font-size:12px;font-weight:700;justify-content:center;margin:0;border-radius:10px;">
            <i data-lucide="user-plus" style="width:14px;height:14px;vertical-align:-2px;margin-right:4px;color:#0284C7;"></i> ${t('profile.btn-connect','Hubungkan')}
          </button>
          <button class="profile-action-btn secondary" type="button" onclick="openFriendConnectModal('scan')" style="padding:9px 8px;font-size:12px;font-weight:700;justify-content:center;margin:0;border-radius:10px;">
            <i data-lucide="camera" style="width:14px;height:14px;vertical-align:-2px;margin-right:4px;color:#10B981;"></i> ${t('profile.btn-scan-qr','Scan & QR')}
          </button>
        </div>

        <div style="display:flex;gap:6px;">
          <button type="button" onclick="switchOnlineTab('teman')" style="flex:1;padding:7px;border-radius:9px;background:#F1F5F9;border:1px solid #E2E8F0;font-size:11px;font-weight:700;color:#475569;display:flex;align-items:center;justify-content:center;gap:4px;cursor:pointer;">
            <i data-lucide="users" style="width:12px;height:12px;"></i> ${t('profile.btn-friend-list','Daftar Teman')}
          </button>
          <button type="button" onclick="switchOnlineTab('papan')" style="flex:1;padding:7px;border-radius:9px;background:#F1F5F9;border:1px solid #E2E8F0;font-size:11px;font-weight:700;color:#475569;display:flex;align-items:center;justify-content:center;gap:4px;cursor:pointer;">
            <i data-lucide="trophy" style="width:12px;height:12px;"></i> ${t('profile.btn-leaderboard','Papan Skor')}
          </button>
        </div>

        <div id="socialSummaryCard" style="display:none;" aria-hidden="true">${socialSummaryBody()}</div>
        <div id="cardIdPribadi" style="display:none;" aria-hidden="true"></div>
      </div>
    </div>

    <!-- 2. Target Latihan Harian -->
    <div class="profile-section-card" id="cardTargetHarian">
      <div class="section-card-header" style="cursor:default;">
        <div class="header-text-group">
          <div class="section-card-title">${t('profile.target-title', 'Target Latihan Harian')}</div>
        </div>
      </div>
      <div class="section-card-body">
        <div class="goal-pills-row" id="profileGoalPills">
          <div class="goal-pill-btn${dailyGoal===5?' active':''}" onclick="selectDailyGoal(this, 5)">
            <span class="goal-time">5 ${t('profile.min-unit','Mnt')}</span>
            <span class="goal-label">${t('profile.goal-easy','Santai')}</span>
          </div>
          <div class="goal-pill-btn${dailyGoal===15?' active':''}" onclick="selectDailyGoal(this, 15)">
            <span class="goal-time">15 ${t('profile.min-unit','Mnt')}</span>
            <span class="goal-label">${t('profile.goal-std','Standar')}</span>
          </div>
          <div class="goal-pill-btn${dailyGoal===30?' active':''}" onclick="selectDailyGoal(this, 30)">
            <span class="goal-time">30 ${t('profile.min-unit','Mnt')}</span>
            <span class="goal-label">${t('profile.goal-hard','Intensif')}</span>
          </div>
        </div>
        <div class="setting-row-item">
          <div class="setting-left-col">
            <div class="setting-item-name">${t('profile.reminder-title','Pengingat Latihan Harian')}</div>
          </div>
          <label class="tactile-toggle">
            <input type="checkbox" id="toggleDailyReminder"${reminderOn?' checked':''} onchange="toggleReminder(this)">
            <span class="tactile-slider"></span>
          </label>
        </div>
      </div>
    </div>

    <!-- 3. Pengalaman Suara & Audio Belajar -->
    <div class="profile-section-card" id="cardSuaraAudio">
      <div class="section-card-header is-collapsible" onclick="toggleCardCollapse('cardSuaraAudio')">
        <div class="header-text-group">
          <div class="section-card-title">${t('profile.audio-title','Suara & Audio Latihan')}</div>
          <div class="section-card-desc">${t('profile.audio-desc','Atur tempo suara percakapan dan efek chime haptik')}</div>
        </div>
        <div class="header-action-group">
          <span class="card-collapsed-pill" id="pillAudioSummary">${currentSpeed}x · ${chimeOn?t('profile.chime-active','Chime Aktif'):t('profile.chime-inactive','Chime Nonaktif')}</span>
          <button class="btn-card-collapse" type="button" id="btnMinimizeSuaraAudio" aria-label="Minimize atau Buka" onclick="event.stopPropagation();toggleCardCollapse('cardSuaraAudio')">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="chevron-icon">
              <polyline points="18 15 12 9 6 15"></polyline>
            </svg>
          </button>
        </div>
      </div>
      <div class="section-card-body">
        <div class="setting-row-item">
          <div class="setting-left-col">
            <div class="setting-item-name">${t('profile.speech-speed-title','Kecepatan Suara Percakapan')}</div>
            <div class="setting-item-desc">${t('profile.speech-speed-desc','Disesuaikan untuk kenyamanan telinga murid')}</div>
          </div>
          <div class="speed-pills-wrap" id="profileAudioSpeedPills">
            <button class="speed-btn${Math.abs(currentSpeed-0.85)<0.05?' active':''}" type="button" onclick="setAudioSpeed(this, '0.85x')">0.85x</button>
            <button class="speed-btn${Math.abs(currentSpeed-1.0)<0.05?' active':''}" type="button" onclick="setAudioSpeed(this, '1.0x')">1.0x</button>
            <button class="speed-btn${Math.abs(currentSpeed-1.15)<0.05?' active':''}" type="button" onclick="setAudioSpeed(this, '1.15x')">1.15x</button>
          </div>
        </div>
        <div class="setting-row-item">
          <div class="setting-left-col">
            <div class="setting-item-name">${t('profile.haptic-title','Efek Suara Haptik (Chime)')}</div>
            <div class="setting-item-desc">${t('profile.haptic-desc','Umpan balik audio lembut saat sentuhan tombol kuis')}</div>
          </div>
          <label class="tactile-toggle">
            <input type="checkbox" id="toggleAudioChime"${chimeOn?' checked':''} onchange="toggleSoundFx(this)">
            <span class="tactile-slider"></span>
          </label>
        </div>
        <div class="setting-row-item">
          <div class="setting-left-col">
            <div class="setting-item-name">${t('profile.auto-audio-title','Putar Suara Soal Otomatis')}</div>
            <div class="setting-item-desc">${t('profile.auto-audio-desc','Memperdengarkan audio saat soal kuis pertama kali tampil')}</div>
          </div>
          <label class="tactile-toggle">
            <input type="checkbox" id="toggleAutoAudio"${autoAudioOn?' checked':''} onchange="toggleAutoAudio(this)">
            <span class="tactile-slider"></span>
          </label>
        </div>
      </div>
    </div>

    <!-- 4. Keamanan & Sinkronisasi Belajar -->
    <div class="profile-section-card" id="cardSyncAkun">
      <div class="section-card-header">
        <div class="section-card-title">${t('profile.sync-title','Sinkronisasi & ID Akun Murid')}</div>
        <div class="section-card-desc">${t('profile.sync-desc','Data progres belajarmu tersimpan aman di cloud')}</div>
      </div>
      <div class="profile-sync-box">
        <div class="sync-status-row" style="color:${syncDotColor}">
          <span>●</span>
          <span>${esc(syncStatusText)}</span>
        </div>
        <div class="sync-id-row">
          <span style="font-size:11px;font-weight:700;color:#64748B;">${t('profile.student-id-label','ID Murid:')}</span>
          <span class="sync-id-val">${esc(studentId)}</span>
          <button class="btn-copy-code" type="button" onclick="navigator.clipboard?.writeText('${esc(studentId)}');showToast(FiezelI18n.t('profile.id-copied','ID Akun Murid disalin!'),'success')">${t('profile.copy-btn','Salin')}</button>
        </div>
      </div>
      <button class="profile-action-btn" type="button" onclick="openSettings()">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:-2px;margin-right:4px;"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>${t('profile.settings-full','Buka Pengaturan Akun Lengkap')}
      </button>
      <button class="profile-action-btn danger" type="button" onclick="openProfileLogoutModal()">
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:-2px;margin-right:4px;"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>${t('profile.logout-device','Keluar dari Perangkat Ini')}
      </button>
    </div>
  </div>`;
}

function onlineView(){
  const tabs=`<div class="progress-tabs profile-tabs" role="tablist">${onlineTabs().map(([id,label])=>`<button type="button" class="progress-tab${onlineTab===id?' active':''}" role="tab" aria-selected="${onlineTab===id}" onclick="switchOnlineTab('${id}')">${id==='teman'?onlineTemanTabLabel(label):esc(label)}</button>`).join('')}</div>`;
  /* m025-277 (§4a): pintu KEDUA ke PAW ARENA (selain kartu Home). Ditaruh di cangkang
     Profil, DI LUAR konten sosial yang bergantung flag/jaringan, supaya arena tetap bisa
     dibuka murid meski offline (arena itu offline-first). Untuk murid, bukan guru. */
  const arenaDoor=(onlineTab==='profil'||isVerifiedTeacher())?'':`<div class="learning-launcher"><button class="launch-card arena-launch" onclick="go('arena')" data-testid="profile-paw-arena"><span class="launch-icon"><i class="fz-i" data-fz-icon="speaking" aria-hidden="true"></i></span><span><small>${esc(FiezelI18n.t('pawarena.subtitle'))}</small><b>${FiezelI18n.t('pawarena.title')}</b></span><i data-lucide="arrow-up-right"></i></button></div>`;
  shell(FiezelI18n.t('social.shell-title'),FiezelI18n.t('social.shell-desc'),`${arenaDoor}${tabs}<div id="onlineRoot">${card(`<p class="muted">${FiezelI18n.t('social.loading')}</p>`)}</div>`);
  setTimeout(warmOnlineTabsInBackground,0);
  renderOnlineTab();
}
function socialOfflineCard(){const pending=(()=>{try{return socialCore()?.outboxPending()||0}catch(_){return 0}})();return card(`<h3>${FiezelI18n.t('social.offline-title')}</h3><p class="muted">${FiezelI18n.t('social.offline-body',{pendingNote:pending?FiezelI18n.t('social.offline-pending',{count:pending}):''})}</p>`,'social-card')}
// Kartu keadaan yang dijanjikan spec: dua kalimat jujur, nol nada gagal. Belajar tidak
// pernah butuh fitur ini, dan kartunya mengatakan itu.
function socialFlagOffCard(flag){return flag==='offline'?socialOfflineCard():card(`<div class="social-soon" data-testid="social-soon"><span class="social-soon-icon"><i class="fz-i" data-fz-icon="speaking" aria-hidden="true"></i></span><h3>${FiezelI18n.t('social.flag-off-title')}</h3><p class="muted">${FiezelI18n.t('social.segera-body')}</p><button class="primary" onclick="go('latihan')" data-testid="social-soon-cta">${FiezelI18n.t('social.segera-cta')}</button></div>`,'social-card')}
async function renderOnlineTab(){
  const seq=++onlineSeq;
  const put=html=>{if(seq!==onlineSeq||(B().getState().view!=='online'&&B().getState().view!=='profile'))return;const el=$('onlineRoot');if(el){el.innerHTML=html;enhanceUI()}};
  const core=socialCore();
  const extra=onlineTab==='teman'?socialClassCardMarkup():'';
  if(onlineTab==='profil'){
    const flag=_socialProbeFlagCache||'on';
    if(core&&!_socialProbeFlagCache){core.probeFlag().then(f=>{_socialProbeFlagCache=f;}).catch(()=>{});}
    return put(tactileProfileCockpitMarkup({flag:(typeof navigator!=='undefined'&&navigator.onLine===false)?'offline':flag}));
  }
  if(onlineTab==='papan'&&onlineBoardTab==='universal'){
    if(typeof navigator!=='undefined'&&navigator.onLine===false)return put(socialOfflineCard());
    warmOnlineTabsInBackground();
    try{return put(await universalLeaderboardMarkup())}catch(_){}
  }
  if(!core)return put(card(`<h3>${FiezelI18n.t('social.not-loaded-title')}</h3><p class="muted">${FiezelI18n.t('social.not-loaded-body')}</p>`,'social-card')+extra);
  if(typeof navigator!=='undefined'&&navigator.onLine===false)return put(socialOfflineCard()+extra);
  let flag=_socialProbeFlagCache;
  if(!flag){
    const [probedFlag]=await Promise.all([
      core.probeFlag().catch(()=>'off'),
      core.ensureAnon().catch(()=>false)
    ]);
    flag=probedFlag;
    _socialProbeFlagCache=flag;
  }else{
    try{await core.ensureAnon()}catch(_){}
  }
  if(flag!=='on')return put(socialFlagOffCard(flag)+extra);
  refreshFriendRequestCount().then(updateTemanBadge).catch(()=>{});
  try{
    if(onlineTab==='teman'){
      const html=await socialTemanMarkup(core);
      _socialTemanHtmlCache=html;
      _socialTemanCacheAt=Date.now();
      return put(html);
    }
    if(onlineTab==='papan')return put(await socialPapanMarkup(core));
    return put(tactileProfileCockpitMarkup({flag}));
  }catch(_){return put(card(`<h3>${FiezelI18n.t('social.degraded-title')}</h3><p class="muted">${FiezelI18n.t('social.degraded-body')}</p>`,'social-card'))}
}
/* ============================ PENDAFTARAN SEKALI (m025-262) ============================
   OWNER: "aktivasi murid ribet — daftar di onboarding, lalu Puter, lalu Pengaturan, lalu
   Online & Teman. Aku mau prosesnya SEKALI SAJA, hanya di onboarding, dan ID online-nya
   pakai yang dari daftar pertama kali."

   Karena itu blok ini adalah SATU-SATUNYA tempat identitas online murid lahir:
     1. Nama yang diketik di onboarding (Step 1) diubah jadi handle yang sah oleh
        socialHandleCandidates() — murni, tanpa jaringan, jadi bisa diuji tanpa DOM.
     2. registerStudentOnce() menerbitkan identitas anonim (cookie fz_id), memilih kandidat
        pertama yang tersedia, lalu membuat profil dengan dua bekas centang persetujuan
        DITANAMKAN: friendsVisible:true, leagueOptIn:true. Sudah mendaftar = tampil di papan
        dengan nama yang dipilih sendiri. Tidak ada lagi kotak centang untuk itu.
     3. Idempoten dan aman dipanggil berkali-kali: profil yang sudah ada dipakai apa adanya,
        dan panggilan yang tumpang tindih berbagi satu promise.
   Kegagalan (offline, flag mati, server diam) TIDAK PERNAH menahan belajar — ia diam, dan
   pendaftaran dicoba lagi di boot berikutnya atau saat murid membuka Online & Teman. */
function rememberSocialHandle(handle){
  const h=String(handle||'').trim().toLowerCase();
  if(!h)return '';
  try{if(B().getState().preferences?.socialHandle!==h){B().getState().preferences={...B().getState().preferences,socialHandle:h};save()}}catch(_){}
  return h;
}
function storedSocialHandle(){try{return String(B().getState().preferences?.socialHandle||'').trim().toLowerCase()}catch(_){return ''}}
window.storedSocialHandle=storedSocialHandle;
/** Nama murid -> daftar kandidat handle yang sah. Murni: nol jaringan, nol DOM. */
function socialHandleCandidates(name,seed){
  let base=String(name||'').toLowerCase();
  try{base=base.normalize('NFD').replace(/[\u0300-\u036f]/g,'')}catch(_){}
  base=base.replace(/[0-9]{6,}/g,'')            // deret mirip nomor HP dibuang, bukan ditolak
           .replace(/[^a-z0-9]+/g,'_')
           .replace(/_+/g,'_')
           .replace(/^[^a-z]+/,'')              // handle wajib mulai dengan huruf
           .replace(/_+$/,'');
  if(base.length>16)base=base.slice(0,16).replace(/_+$/,'');
  if(base.length<3)base='murid';
  const rnd=Number.isFinite(Number(seed))?Math.abs(Math.floor(Number(seed))):Math.floor(Math.random()*1e6);
  const out=[base];
  for(let i=2;i<=5;i++)out.push(base+i);
  out.push(base+((rnd%90)+10));
  out.push(base+((rnd%900)+100));
  out.push('murid'+((rnd%9000)+1000));
  return out.filter((h,i)=>h.length>=3&&h.length<=20&&out.indexOf(h)===i);
}
window.__fzSocialHandleCandidates=socialHandleCandidates;
let studentRegistrationPromise=null;
/**
 * Mendaftar SEKALI. Mengembalikan {ok, handle, profile} atau {ok:false, message}.
 * @param {{name?:string}} [opts]
 */
function registerStudentOnce(opts){
  if(studentRegistrationPromise)return studentRegistrationPromise;
  studentRegistrationPromise=(async()=>{
    const core=socialCore();
    if(!core)return {ok:false,message:FiezelI18n.t('social.not-loaded-body')};
    try{await core.ensureAnon()}catch(_){}
    // Profil yang SUDAH ada selalu menang — mendaftar dua kali adalah persis keluhan owner.
    try{
      const me=await core.api.profileMe();
      if(me.ok&&me.data?.profile){
        B().setSocialProfileCache(me.data.profile);
        const gEmail=self.FiezelGoogle?.rememberedEmail?.()||'';
        const emailPrefix=gEmail?gEmail.split('@')[0].toLowerCase():'';
        const cand=(typeof socialHandleCandidates==='function')?socialHandleCandidates(name)[0]:'';
        if(cand && (me.data.profile.handle.toLowerCase()===emailPrefix || (me.data.profile.handle.startsWith('murid') && !cand.startsWith('murid')))){
          try{
            const ren=await core.api.profileRename(cand,name);
            if(ren&&ren.ok&&ren.data?.profile){
              B().setSocialProfileCache(ren.data.profile);
              return {ok:true,handle:rememberSocialHandle(ren.data.profile.handle),profile:ren.data.profile};
            }
          }catch(_){}
        }
        return {ok:true,handle:rememberSocialHandle(me.data.profile.handle),profile:me.data.profile};
      }
    }catch(_){}
    const name=String(opts?.name||'').trim()||learnerName();
    let lastMessage='';
    const candidates=(typeof socialHandleCandidates==='function')?socialHandleCandidates(name):[name];
    const cand=candidates.find(c=>core.validateHandle(c).ok)||candidates[0];
    const v=core.validateHandle(cand);
    if(v.ok){
      let free=false;
      try{
        const chk=await core.api.profileCheck(v.handle);
        const avail=(chk?.data?.available!==undefined)?chk.data.available:(chk?.data?.data?.available!==undefined?chk.data.data.available:(chk?.available!==undefined?chk.available:false));
        free=!!(chk.ok&&avail===true);
        if(!chk.ok)lastMessage=chk.message||lastMessage;
      }catch(_){}
      if(free){
        const res=await core.api.profileCreate({handle:v.handle,friendsVisible:true,leagueOptIn:true});
        if(res.ok){B().setSocialProfileCache(res.data?.profile||null);socialSummaryAt=0;try{queueSocialEvidence()}catch(_){}return {ok:true,handle:rememberSocialHandle(v.handle),profile:B().getSocialProfileCache()}}
        if(res.error==='profile_exists'){
          try{const me2=await core.api.profileMe();if(me2.ok&&me2.data?.profile){B().setSocialProfileCache(me2.data.profile);return {ok:true,handle:rememberSocialHandle(me2.data.profile.handle),profile:me2.data.profile}}}catch(_){}
          return {ok:true,handle:rememberSocialHandle(v.handle)};
        }
        if(res.error==='handle_taken'){
          return {ok:false,error:'handle_taken',handle:v.handle,message:FiezelI18n.t('social.error-handle-taken','Nama itu sudah dipakai orang lain — coba variasi lain.')};
        }
        return {ok:false,message:res.message};
      }else{
        return {ok:false,error:'handle_taken',handle:v.handle,message:FiezelI18n.t('social.error-handle-taken','Nama itu sudah dipakai orang lain — coba variasi lain.')};
      }
    }
    return {ok:false,message:lastMessage||FiezelI18n.t('social.degraded-body')};
  })().finally(()=>{studentRegistrationPromise=null});
  return studentRegistrationPromise;
}
window.registerStudentOnce=registerStudentOnce;
/** Jalur diam: dipakai sesudah onboarding dan saat boot. Nol toast, nol gerbang. */
async function maybeRegisterStudentOnce(){
  if(isVerifiedTeacher())return false;
  const core=socialCore();
  if(!core)return false;
  if(typeof navigator!=='undefined'&&navigator.onLine===false)return false;
  try{if(await core.probeFlag()!=='on')return false}catch(_){return false}
  const res=await registerStudentOnce();
  if(res.ok)repaintQuietly();
  return res.ok===true;
}
window.maybeRegisterStudentOnce=maybeRegisterStudentOnce;
let studentSyncHandlePromise=null;
/**
 * Migrasi otomatis dan sinkronisasi handle sosial murid lama/login.
 * Menjamin murid dengan profil 'kargasasa' tidak tertahan di handle lama seperti '@fitrah' (leaked email prefix)
 * atau fallback generik 'murid*'.
 */
async function maybeSyncLearnerSocialHandle(opts={}){
  if(studentSyncHandlePromise&&!opts.force)return studentSyncHandlePromise;
  studentSyncHandlePromise=(async()=>{
    if(isVerifiedTeacher())return false;
    const core=socialCore();
    if(!core||typeof core.api?.profileRename!=='function')return false;
    if(typeof navigator!=='undefined'&&navigator.onLine===false)return false;
    try{if(await core.probeFlag()!=='on')return false}catch(_){return false}

    let name=learnerName();
    if(!name||name.toLowerCase()==='murid'||name===B().getFallbackLearnerName()){
      try{
        const onbName=self.FiezelOnboarding?.storedName?.()||localStorage.getItem('fz_user_name');
        if(onbName && onbName.toLowerCase()!=='murid' && onbName!==B().getFallbackLearnerName()) name=onbName;
      }catch(_){}
    }
    if(!name||name.toLowerCase()==='murid'||name===B().getFallbackLearnerName())return false;
    if(typeof socialHandleCandidates!=='function')return false;
    const candidates=socialHandleCandidates(name);
    const cand=candidates&&candidates[0]?candidates[0].toLowerCase():'';
    if(!cand)return false;

    let currentHandle=(B().getSocialProfileCache()?.handle||'').toLowerCase();
    if(!currentHandle){
      try{
        const me=await core.api.profileMe();
        if(me.ok&&me.data?.profile){
          B().setSocialProfileCache(me.data.profile);
          currentHandle=(me.data.profile.handle||'').toLowerCase();
        }
      }catch(_){}
    }
    if(!currentHandle)return false;

    const gEmail=self.FiezelGoogle?.rememberedEmail?.()||'';
    const emailPrefix=gEmail?gEmail.split('@')[0].toLowerCase():'';
    const isEmailLeak=emailPrefix&&currentHandle===emailPrefix;
    const isGenericMurid=currentHandle.startsWith('murid')&&!cand.startsWith('murid');
    const isMismatch=currentHandle!==cand;

    const shouldSync=opts.force||isEmailLeak||isGenericMurid||(opts.onNameChange&&isMismatch);
    if(!shouldSync||currentHandle===cand)return false;

    // Coba rename ke kandidat utama
    const ren=await core.api.profileRename(cand,name);
    if(ren&&ren.ok&&ren.data?.profile){
      B().setSocialProfileCache(ren.data.profile);
      rememberSocialHandle(ren.data.profile.handle);
      try{repaintQuietly()}catch(_){}
      return true;
    }
    // Jika kandidat utama bentrok (handle_taken) saat migrasi email leak, coba kandidat turunan berikutnya
    if(ren&&ren.error==='handle_taken'&&(isEmailLeak||isGenericMurid)){
      for(let i=1;i<candidates.length;i++){
        const altCand=candidates[i].toLowerCase();
        const altRen=await core.api.profileRename(altCand,name);
        if(altRen&&altRen.ok&&altRen.data?.profile){
          B().setSocialProfileCache(altRen.data.profile);
          rememberSocialHandle(altRen.data.profile.handle);
          try{repaintQuietly()}catch(_){}
          return true;
        }
      }
    }
    return false;
  })().finally(()=>{studentSyncHandlePromise=null});
  return studentSyncHandlePromise;
}
window.maybeSyncLearnerSocialHandle=maybeSyncLearnerSocialHandle;

/**
 * Handle sosial efektif untuk ditampilkan di seluruh permukaan UI (Cockpit, ID Kamu, QR, dll).
 * Mengutamakan nama murid sah dibanding residu email prefix atau fallback 'murid'.
 */
function effectiveLearnerSocialHandle(){
  const rawName=learnerName();
  let name=(rawName && rawName.toLowerCase()!=='murid' && rawName!==B().getFallbackLearnerName())?rawName:'';
  if(!name){
    try{
      const onbName=self.FiezelOnboarding?.storedName?.()||localStorage.getItem('fz_user_name');
      if(onbName && onbName.toLowerCase()!=='murid' && onbName!==B().getFallbackLearnerName()) name=onbName;
    }catch(_){}
  }
  const candName=(name && typeof socialHandleCandidates==='function')
    ? socialHandleCandidates(name)[0]
    : '';
  const gEmail=self.FiezelGoogle?.rememberedEmail?.()||'';
  const emailPrefix=gEmail?gEmail.split('@')[0].toLowerCase():'';
  const acc=self.FiezelAccount?.getAccount?.()||self.FiezelAccount?.state?.();
  const accHandle=acc?.handle||'';
  let serverHandle=(B().getSocialProfileCache()?.handle||'').toLowerCase();
  let storedH=storedSocialHandle()||'';

  const isEmailLeak=emailPrefix && (serverHandle===emailPrefix || storedH===emailPrefix);
  const isGenericMurid=serverHandle.startsWith('murid') && candName && !candName.startsWith('murid');
  if(candName && (isEmailLeak || isGenericMurid || !serverHandle)){
    if(storedH===emailPrefix || !storedH){
      try{rememberSocialHandle(candName)}catch(_){}
    }
    try{if(typeof maybeSyncLearnerSocialHandle==='function')maybeSyncLearnerSocialHandle();}catch(_){}
    return candName;
  }
  return serverHandle || accHandle || candName || storedH || emailPrefix || 'murid';
}
window.effectiveLearnerSocialHandle=effectiveLearnerSocialHandle;

/** Jalur Pengaturan (murid lama yang sudah belajar sebelum sistem ini ada). */
async function registerStudentFromSettings(){
  const btn=$('studentRegisterBtn');if(btn){btn.disabled=true;btn.textContent=FiezelI18n.t('social.creating')}
  const res=await registerStudentOnce();
  if(res.ok){showToast(FiezelI18n.t('social.created-toast',{handle:res.handle||storedSocialHandle()}),'success');socialMicroMoment('profile');try{render()}catch(_){}return}
  if(btn){btn.disabled=false;btn.textContent=FiezelI18n.t('social.create-btn')}
  showToast(res.message||FiezelI18n.t('social.degraded-body'));
}
window.registerStudentFromSettings=registerStudentFromSettings;
/** Kartu pendaftaran di Pengaturan -> Profil. Sudah terdaftar = hanya menampilkan ID. */
function studentRegistrationMarkup(){
  const handle=effectiveLearnerSocialHandle();
  if(handle)return `<div class="setting-row"><span class="setting-icon"><i data-lucide="at-sign"></i></span><span><b>${esc(FiezelI18n.t('social2.my-id',{handle}))}</b><small>${esc(FiezelI18n.t('social.profile-desc'))}</small></span></div>`;
  return `<div class="setting-row"><span class="setting-icon"><i data-lucide="user-plus"></i></span><span><b>${esc(FiezelI18n.t('social.create-title'))}</b><small>${esc(FiezelI18n.t('social.create-desc'))}</small></span></div><div class="actions"><button type="button" class="primary" id="studentRegisterBtn" onclick="registerStudentFromSettings()"><i data-lucide="user-plus"></i> ${FiezelI18n.t('social.create-btn')}</button></div>`;
}
/* ---------------------------------------------------------------- tab PROFIL */
async function socialProfilMarkup(core){
  const settingsCard=card(`<div style="display:flex;align-items:center;justify-content:space-between">
    <div>
      <h3 style="margin:0;font-size:15px;color:var(--text)">${FiezelI18n.t('settings.online-pengaturan-judul')}</h3>
      <small style="color:var(--muted)">Kecepatan suara, notifikasi, tema, dan akun</small>
    </div>
    <button type="button" class="text-button" onclick="openSettings()" style="font-weight:700;color:var(--text);display:flex;align-items:center;gap:4px">Buka <i data-lucide="sliders-horizontal"></i></button>
  </div>`,'social-card');
  const me=await core.api.profileMe();
  if(me.ok&&me.data?.profile){
    B().setSocialProfileCache(me.data.profile);
    try{if(typeof maybeSyncLearnerSocialHandle==='function')maybeSyncLearnerSocialHandle();}catch(_){}
    const p=me.data.profile;
    const dispHandle=effectiveLearnerSocialHandle()||p.handle;
    const board=await core.api.boardFriends();
    const pb=board.ok&&board.data?.me?Number(board.data.me.pb)||0:null;
    return card(`<div class="social-me"><span class="social-avatar" aria-hidden="true">${esc(String(dispHandle||'?').charAt(0).toUpperCase())}</span><div><h3>@${esc(dispHandle)}</h3><p class="muted">${FiezelI18n.t('social.profile-desc')}</p></div></div>
      <div class="stats social-stats"><div>${stat(FiezelI18n.t('social.stat-weekly-pb'),pb==null?'—':pb+' PB')}</div><div>${stat(FiezelI18n.t('level.source-manual'),esc(p.band||'—'))}</div><div>${stat(FiezelI18n.t('social.stat-streak'),FiezelI18n.t('social.stat-streak-value',{days:Number(p.streakDays)||0}))}</div></div>
      <p class="muted">${FiezelI18n.t('social.pb-explain')}</p>`,'social-card')
      +card(`<h3>${FiezelI18n.t('social3.my-id-title')}</h3><p class="fz2-myid" data-testid="my-social-id">@${esc(dispHandle)}</p><div class="modal-actions"><button onclick="socialCopyId()" data-testid="copy-id-btn"><i data-lucide="copy"></i> ${FiezelI18n.t('social3.copy-id')}</button><button class="primary" onclick="openProfileQr()" data-testid="show-qr-btn"><i data-lucide="qr-code"></i> ${FiezelI18n.t('social3.show-qr')}</button></div>`,'social-card')
      +settingsCard;
  }
  if(me.error==='profile_required'){
    B().setSocialProfileCache(null);
    // Tidak ada lagi formulir, tidak ada lagi kotak centang: ID online adalah nama dari
    // pendaftaran pertama (onboarding). Yang belum punya profil didaftarkan di sini juga,
    // sekali ketuk, dengan handle turunan nama yang sama.
    return card(`<h3>${FiezelI18n.t('social.create-title')}</h3>
      <p class="muted">${FiezelI18n.t('social.create-desc')}</p>
      <div class="modal-actions"><button class="primary" id="socialCreateBtn" onclick="socialCreateProfile()"><i data-lucide="user-plus"></i> ${FiezelI18n.t('social.create-btn')}</button></div>`,'social-card')
      +settingsCard;
  }
  return card(`<h3>${FiezelI18n.t('social.profile-error-title')}</h3><p class="muted">${esc(me.message)}</p>`,'social-card')+settingsCard;
}
async function socialCreateProfile(){
  const btn=$('socialCreateBtn');if(btn){btn.disabled=true;btn.textContent=FiezelI18n.t('social.creating')}
  const res=await registerStudentOnce();
  if(res.ok){showToast(FiezelI18n.t('social.created-toast',{handle:res.handle||''}),'success');socialMicroMoment('profile');renderOnlineTab();return}
  if(btn){btn.disabled=false;btn.innerHTML=`<i data-lucide="user-plus"></i> ${FiezelI18n.t('social.create-btn')}`;enhanceUI()}
  showToast(res.message);
}
window.socialCreateProfile=socialCreateProfile;
/* ---------------------------------------------------------------- tab TEMAN */
function socialClassCardMarkup(){const classCode=learnerClassCode();return card(`<div class="fz2-classrow"><div><h3>${FiezelI18n.t('social2.class-title')}</h3><p class="muted">${classCode?esc(FiezelI18n.t('social2.class-current',{code:classCode})):FiezelI18n.t('social2.class-desc')}</p></div><button type="button" class="${classCode?'':'primary'}" onclick="openJoinClassModal()" data-testid="teman-join-class"><i data-lucide="school"></i> ${classCode?FiezelI18n.t('social2.class-change'):FiezelI18n.t('social2.class-btn')}</button></div>`,'social-card')}
function socialNeedProfileCard(){return card(`<h3>${FiezelI18n.t('social.need-profile-title')}</h3><p class="muted">${FiezelI18n.t('social.need-profile-body')}</p><div class="modal-actions"><button class="primary" onclick="switchOnlineTab('profil')"><i data-lucide="user-plus"></i> ${FiezelI18n.t('social.create-btn')}</button></div>`,'social-card')}
async function socialTemanMarkup(core){
  let fr={ok:false},reqList=[],activeStages=[];
  try {
    const [friendsRes, requestsRes, stagesRes] = await Promise.all([
      core.api.friends(),
      core.api.friendRequests().catch(()=>({ok:false})),
      core.api.stageActive().catch(()=>({ok:false}))
    ]);
    fr = friendsRes;
    if (requestsRes?.ok && Array.isArray(requestsRes.data?.requests)) reqList = requestsRes.data.requests;
    if (stagesRes?.ok && Array.isArray(stagesRes.data?.stages)) activeStages = stagesRes.data.stages;
  } catch(e) {
    fr = {ok:false, message: String(e?.message||e)};
  }
  if(fr.error==='profile_required')return socialNeedProfileCard()+socialClassCardMarkup();
  if(!fr.ok)return card(`<h3>${FiezelI18n.t('social.friends-error-title')}</h3><p class="muted">${esc(fr.message)}</p>`,'social-card');
  const friends=Array.isArray(fr.data?.friends)?fr.data.friends:[];
  const cheers=Array.isArray(fr.data?.cheersToday)?fr.data.cheersToday:[];
  B().setSocialRequestCount(reqList.length);

  // URL undangan ?invite=KODE dari share-sheet teman → prefill kolom tukar kode.
  let urlInvite='';try{urlInvite=String(new URLSearchParams(location.search).get('invite')||'').trim()}catch(_){urlInvite=''}
  if(!urlInvite){
    try{
      const pend=inviteLink()?.pending?.();
      if(pend&&pend.code)urlInvite=String(pend.code);
    }catch(_){}
  }
  const inviteCard=card(`<h3>${FiezelI18n.t('social.invite-title')}</h3><p class="muted">${FiezelI18n.t('social.invite-desc')}</p>
    ${socialInviteLast?`<div class="social-code" id="socialInviteCode">${esc(socialInviteLast.code)}</div><p class="muted">${FiezelI18n.t('social.invite-expires',{date:esc(socialInviteLast.expiresDay||'')})}.</p><div class="modal-actions"><button onclick="socialCopyInvite()"><i data-lucide="copy"></i> ${FiezelI18n.t('social.copy-code-btn')}</button><button class="primary" onclick="socialShareInvite()"><i data-lucide="share-2"></i> ${FiezelI18n.t('social.share-btn')}</button></div>`:''}
    <div class="modal-actions"><button ${socialInviteLast?'':'class="primary"'} id="socialMintBtn" onclick="socialMintInvite()"><i data-lucide="ticket"></i> ${socialInviteLast?FiezelI18n.t('social.new-code-btn'):FiezelI18n.t('social.print-code-btn')}</button></div>`,'social-card');
  const redeemCard=card(`<h3>${FiezelI18n.t('social.have-code-title')}</h3><label class="endpoint-label">${FiezelI18n.t('social.invite-code-label')}<input id="socialRedeemInput" type="text" maxlength="12" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="mis. K3JQ7W2A" value="${esc(urlInvite)}"></label><div class="modal-actions"><button class="primary" id="socialRedeemBtn" onclick="socialRedeem()"><i data-lucide="handshake"></i> ${FiezelI18n.t('social.redeem-btn')}</button></div>`,'social-card');
  const cheerFeed=cheers.length?card(`<h3>${FiezelI18n.t('social.cheers-title')}</h3>${cheers.map(c=>{const m=core.stickerMeta(c.sticker);return `<div class="row"><span>${m?m.emoji:''} ${FiezelI18n.t('social.cheer-from',{handle:esc(c.handle)})}</span><b>×${Math.max(1,Number(c.cnt)||1)}</b></div>`}).join('<hr>')}`,'social-card'):'';
  const myHandle=B().getSocialProfileCache()?.handle||'';
  const addCard=card(`<h3>${FiezelI18n.t('social2.add-title')}</h3><p class="muted">${FiezelI18n.t('social2.add-desc')}</p>${myHandle?`<p class="fz2-myid" data-testid="my-social-id">${esc(FiezelI18n.t('social2.my-id',{handle:myHandle}))}</p>`:''}<div class="fz2-inline"><input id="socialAddInput" type="text" maxlength="21" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="@nama_teman" aria-label="${FiezelI18n.t('social2.add-label')}" data-testid="add-friend-input"><button class="primary" id="socialAddBtn" onclick="socialAddByHandle()" data-testid="add-friend-submit"><i data-lucide="user-plus"></i> ${FiezelI18n.t('social2.add-btn')}</button></div>`,'social-card fz2-add-card');
  const classCard=socialClassCardMarkup();
  const list=friends.length?friends.map(f=>{
    const vis=f.visible!==false;
    const hClean=String(f.handle||'').replace(/^@/,'').toLowerCase();
    const liveStage=activeStages.find(s=>String(s.hostHandle||'').toLowerCase()===hClean);
    const milestones=vis&&Array.isArray(f.milestones)?f.milestones.slice(0,3).map(m=>`<span class="social-chip">${esc(core.milestoneLabel(m.kind))}</span>`).join(''):'';
    const liveBadge=liveStage?`<span class="fz-stage-live-badge" data-testid="live-badge" style="background:#E53935;color:#FFF;font-size:10px;font-weight:800;padding:2px 6px;border-radius:6px;display:inline-flex;align-items:center;gap:4px;margin-left:6px;"><span class="fz-stage-live-dot" style="width:6px;height:6px;border-radius:50%;background:#FFF;"></span>LIVE (${esc(liveStage.roomId)})</span>`:'';
    const liveBtn=liveStage?`<button type="button" class="social-voice-btn" style="background:#00E5FF;color:#0F172A;font-weight:800;border:none;" onclick="openLiveVoiceStage('${esc(liveStage.roomId)}')" data-testid="join-stage-live"><i data-lucide="audio-lines"></i> Nonton Live</button>`:'';
    return `<div class="social-friend"><span class="social-avatar" aria-hidden="true">${esc(String(f.handle||'?').charAt(0).toUpperCase())}</span><div class="social-friend-body"><b>@${esc(f.handle)}</b>${liveBadge}<small>${esc(core.presenceLabel(f))}${vis&&f.band?` · ${esc(f.band)}`:''}${vis&&Number(f.streakDays)>0?` · 🔥 ${Number(f.streakDays)} hari`:''}</small>${milestones?`<div class="social-chips">${milestones}</div>`:''}</div><div class="social-friend-acts">${liveBtn}<button type="button" class="social-voice-btn" onclick="socialAjakVoice('${esc(f.handle)}')" data-testid="ajak-voice-${esc(f.handle)}" aria-label="${esc(FiezelI18n.t('social3.voice-ajak'))}"><i data-lucide="mic"></i> ${esc(FiezelI18n.t('social3.voice-ajak'))}</button><button type="button" class="social-cheer-btn" onclick="socialOpenCheer('${esc(f.handle)}')" aria-label="${FiezelI18n.t('social.cheer-modal-title',{handle:esc(f.handle)})}">👏 ${FiezelI18n.t('social.cheer-btn')}</button></div></div>`;
  }).join(''):`<div class="social-empty"><p><b>${FiezelI18n.t('social.no-friends-title')}</b></p><p class="muted">${FiezelI18n.t('social.no-friends-body')}</p></div>`;
  const reqList2=reqList.filter(r=>!/^$/.test(String(r.handle||'')));
  const reqSection=card(`<h3>${FiezelI18n.t('social3.req-section-title')}</h3><p class="muted">${FiezelI18n.t('social3.req-section-desc')}</p>${reqList2.length?reqList2.map(r=>friendRequestRow(r)).join(''):`<div class="social-empty"><p class="muted">${FiezelI18n.t('social3.req-none')}</p></div>`}`,'social-card');
  return addCard+classCard+reqSection+card(`<h3>${FiezelI18n.t('social.friends-list-title',{count:friends.length})}</h3><p class="muted">${FiezelI18n.t('social.friends-list-desc')}</p>${list}`,'social-card')+cheerFeed+`<details class="fz2-more"${socialInviteLast?' open':''}><summary>${FiezelI18n.t('social2.more-ways')}</summary>${inviteCard}${redeemCard}</details>`;
}
async function socialMintInvite(){
  const core=socialCore();if(!core)return;
  const btn=$('socialMintBtn');if(btn)btn.disabled=true;
  const res=await core.api.invite();
  if(res.ok&&res.data?.code){
    socialInviteLast={code:String(res.data.code),expiresDay:String(res.data.expiresDay||'')};
    storeSocialInvite(socialInviteLast.code,socialInviteLast.expiresDay);
    _socialTemanCacheAt=0;
    showToast(FiezelI18n.t('social.code-created-toast'),'success');
    render();
    return;
  }
  if(btn)btn.disabled=false;
  showToast(res.message);
}
window.socialMintInvite=socialMintInvite;
function socialCopyInvite(){
  const code=socialInviteLast?.code;if(!code)return;
  try{navigator.clipboard?.writeText?.(code).then(()=>showToast(FiezelI18n.t('social.code-copied-toast'),'success')).catch(()=>showToast(FiezelI18n.t('social.code-copy-manual-toast',{code})))}catch(_){showToast(FiezelI18n.t('social.code-copy-manual-toast',{code}))}
}
window.socialCopyInvite=socialCopyInvite;
function socialShareInvite(){
  const code=socialInviteLast?.code;if(!code)return;
  // KENAPA `url` DIKIRIM TERPISAH, bukan diselipkan ke dalam `text`: WhatsApp/Telegram hanya
  // membuat pratinjau yang bisa diketuk untuk field `url` share sheet. Sebelum ini seluruh
  // undangan adalah satu kalimat, jadi di sebagian klien tautannya mendarat sebagai teks
  // mati — murid melihat alamat, bukan tombol.
  //
  // Kodenya TETAP ikut di dalam teks. Kalau tautannya mati di peramban dalam-aplikasi, kode
  // telanjang itulah yang masih bisa ditempel, dan FiezelInviteLink.extract() di sisi
  // penerima memang dibuat untuk menemukannya di tengah kalimat.
  const link=inviteLink();
  const payload=link
    ?link.sharePayload(code,{text:FiezelI18n.t('social.share-body')})
    :{title:'FIEZEL',text:FiezelI18n.t('social.share-text',{url:(()=>{try{return location.origin+location.pathname}catch(_){return './'}})()+'?invite='+code}),url:'',code};
  try{
    if(typeof navigator!=='undefined'&&typeof navigator.share==='function'){
      const data=payload.url?{title:payload.title,text:payload.text,url:payload.url}:{title:payload.title,text:payload.text};
      navigator.share(data).catch(()=>{});return;
    }
  }catch(_){}
  // Tanpa share sheet (desktop, peramban lama): SELURUH pesan disalin — tautan + kode —
  // bukan cuma delapan karakter yang tidak menjelaskan apa-apa saat ditempel ke chat.
  const full=payload.url?payload.text+'\n'+payload.url:payload.text;
  try{navigator.clipboard?.writeText?.(full).then(()=>showToast(FiezelI18n.t('social.share-copied-toast'),'success')).catch(()=>socialCopyInvite())}catch(_){socialCopyInvite()}
}
window.socialShareInvite=socialShareInvite;
let socialRedeemBusy=false;
async function socialRedeem(){
  if(socialRedeemBusy)return;
  const core=socialCore();if(!core)return;
  const raw=String($('socialRedeemInput')?.value||'').trim();
  if(!raw)return showToast(FiezelI18n.t('social.redeem-empty-toast'));
  // Murid menempel APA YANG DIA PUNYA: kadang kode, sering seluruh pesan WhatsApp, kadang
  // tautannya saja. Sebelum ini string mentah itu dikirim apa adanya dan server menolaknya
  // sebagai kode tidak berlaku — kegagalan yang terlihat seperti kode temannya yang rusak.
  const link=inviteLink();
  let code=raw;
  if(link){
    const hit=link.extract(raw);
    code=hit&&hit.kind===link.KIND_FRIEND?hit.code:link.normalizeCode(raw);
    if(!link.isServerShaped(code))return showToast(FiezelI18n.t('social.redeem-not-found-toast'),'warn');
  }
  // Offline handling: simpan kode ke link.setPending() dan beri tahu murid
  if(typeof navigator!=='undefined'&&navigator.onLine===false){
    try{link?.setPending?.({code:code,kind:link?.KIND_FRIEND||'friend',source:'offline_redeem'})}catch(_){}
    showToast(FiezelI18n.t('social.deeplink-offline')||'Sedang offline. Kode disimpan dan akan otomatis ditukarkan saat tersambung kembali.','info');
    return;
  }
  socialRedeemBusy=true;
  const btn=$('socialRedeemBtn')||document.querySelector('button[onclick*="socialRedeem"]');
  if(btn)btn.disabled=true;
  try{
    const res=await core.api.redeem(code);
    if(res.ok&&res.data?.friend){
      try{link?.markHandled(code)}catch(_){}
      socialNotifyResync();socialSummaryAt=0;
      try{broadcastSocialSync('invite_redeemed',{code:code})}catch(_){}
      showToast(FiezelI18n.t('social.redeem-success-toast',{handle:res.data.friend.handle}),'success');socialMicroMoment('friend');render();return;
    }
    showToast(res.message);
  }finally{
    socialRedeemBusy=false;
    if(btn)btn.disabled=false;
  }
}
window.socialRedeem=socialRedeem;
function socialOpenCheer(handle){
  const core=socialCore();if(!core)return;
  openModal(`<div class="modal-mark">${FiezelI18n.t('social.cheer-modal-mark')}</div><h2>${FiezelI18n.t('social.cheer-modal-title',{handle:esc(handle)})}</h2><p>${FiezelI18n.t('social.cheer-modal-desc')}</p><div class="social-sticker-grid">${core.STICKERS.map(s=>`<button type="button" class="social-sticker" onclick="socialSendCheer('${esc(handle)}','${s.id}')"><span aria-hidden="true">${s.emoji}</span><small>${esc(s.label)}</small></button>`).join('')}</div><div class="modal-actions"><button onclick="closeModal()">${FiezelI18n.t('social.cheer-cancel-btn')}</button></div>`);
}
window.socialOpenCheer=socialOpenCheer;
async function socialSendCheer(handle,sticker){
  const core=socialCore();if(!core)return;
  closeModal();
  const res=await core.api.cheer(handle,sticker);
  if(res.ok){const m=core.stickerMeta(sticker);showToast(FiezelI18n.t('social.cheer-sent-toast',{emoji:m?m.emoji:'👏',handle}),'success');socialMicroMoment('cheer');return}
  // 429 = jatah 5/hari/teman habis — dijawab ramah, bukan sebagai kesalahan murid.
  showToast(res.error==='rate_limited'?FiezelI18n.t('social.cheer-limit-toast',{handle}):res.message);
}
window.socialSendCheer=socialSendCheer;
/* ---------------------------------------------------------------- tab PAPAN PERINGKAT (UNIVERSAL TOP 100 + TEMAN + LIGA) */
let universalLeaderboardCache=null;
function readUniversalRankNotifs(){
  try{
    const raw=localStorage.getItem((B().UNIV_RANK_NOTIFS_KEY||'fiezel-univ-rank-notifs-v1'));
    if(!raw)return [];
    const arr=JSON.parse(raw);
    return Array.isArray(arr)?arr.filter(x=>x&&x.id&&Number.isFinite(Number(x.rank))):[];
  }catch(_){return []}
}
function writeUniversalRankNotifs(list){
  try{localStorage.setItem((B().UNIV_RANK_NOTIFS_KEY||'fiezel-univ-rank-notifs-v1'),JSON.stringify((Array.isArray(list)?list:[]).slice(0,14)))}catch(_){}
}
function universalRankUnreadCount(){
  return readUniversalRankNotifs().filter(x=>!x.read).length;
}
function markUniversalRankNotifsRead(){
  const list=readUniversalRankNotifs();
  if(!list.some(x=>!x.read))return false;
  writeUniversalRankNotifs(list.map(x=>({...x,read:true})));
  return true;
}
function pushDailyTopRankNotif(me,day,totalParticipants){
  if(!me||!(Number(me.rank)>=1&&Number(me.rank)<=100))return false;
  const d=String(day||studyDayKey(Date.now(),B().getState())).slice(0,10);
  const id='univ-top100-'+d;
  const list=readUniversalRankNotifs();
  const existingIdx=list.findIndex(x=>x.id===id);
  const rank=Math.max(1,Math.floor(Number(me.rank)||1));
  const total=Math.max(rank,Math.floor(Number(totalParticipants)||1));
  const xp=Math.max(50,Math.floor(Number(me.xpTotal)||50));
  if(existingIdx>=0){
    if(list[existingIdx].rank===rank&&list[existingIdx].xp===xp)return false;
    list[existingIdx]={...list[existingIdx],rank,total,xp};
    writeUniversalRankNotifs(list);
    return false;
  }
  const entry={id,kind:'universal_top100',day:d,rank,total,xp,read:false,at:Date.now()};
  writeUniversalRankNotifs([entry,...list]);
  try{refreshNotifBadge()}catch(_){}
  try{
    if(typeof Notification!=='undefined'&&Notification.permission==='granted'){
      const titleText=FiezelI18n.t('univ.notif-title',{rank});
      const bodyText=FiezelI18n.t('univ.notif-sub',{day:d,xp,total});
      if(navigator?.serviceWorker?.ready){
        navigator.serviceWorker.ready.then(reg=>reg?.showNotification?.(titleText,{body:bodyText,icon:'./icon-192.png',badge:'./icon-192.png',tag:id})).catch(()=>{});
      }else{
        new Notification(titleText,{body:bodyText,icon:'./icon-192.png',tag:id});
      }
    }
  }catch(_){}
  return true;
}
function computeLocalUniversalFallbackPayload(){
  const today=studyDayKey(Date.now(),B().getState());
  const myName=learnerName();
  const myHandle=effectiveLearnerSocialHandle();
  const myBand=getActiveLevel()||'A1';
  const myStreak=Math.max(0,Number(B().getState()?.streak)||0);
  const myAns=Math.max(0,Number(B().getState()?.totalAnswered)||0);
  const myCor=Math.max(0,Number(B().getState()?.totalCorrect)||0);
  const myLvl=Math.max(1,Math.min(6,Number(B().getState()?.level)||1));
  const myDaily=(B().getState()?.daily?.date===today?Math.max(0,Number(B().getState()?.daily?.attempts)||0):0)*20;
  const myXp=50+myCor*15+myAns*5+myStreak*25+myLvl*40;
  const me={
    rank:1,
    inTop100:true,
    handle:myHandle,
    displayName:myName,
    avatarData:sanitizeProfileAvatarDataUrl(B().getState()?.profileAvatar),
    band:myBand,
    xpTotal:myXp,
    dailyXp:myDaily,
    streakDays:myStreak,
    isMe:true
  };
  return {ok:true,day:today,updatedAt:Date.now(),totalParticipants:1,top100:[me],me};
}
async function syncAndCheckUniversalLeaderboard(opts={}){
  if(isVerifiedTeacher())return null;
  if(typeof navigator!=='undefined'&&navigator.onLine===false)return universalLeaderboardCache;
  const now=Date.now();
  if(!opts.force&&universalLeaderboardCache&&now-B().getUniversalLeaderboardLastSyncAt()<120000){
    return universalLeaderboardCache;
  }
  const base=(typeof cfApiBase==='function'?cfApiBase():(self.FIEZEL_CF_CONFIG?.base||'')).replace(/\/+$/,'');
  let data=null;
  if(base&&typeof fetch==='function'){
    try{
      const core=socialCore();
      const curName=learnerName();
      const canSyncOwnName=!isLocalTestServer()&&localUsernameQuickProblem(curName).ok===true;
      if(canSyncOwnName){
        if(core&&typeof core.ensureAnon==='function'){try{await core.ensureAnon()}catch(_){}}
        const bodyPayload={
          displayName:curName,
          handle:effectiveLearnerSocialHandle(),
          profileAvatar:sanitizeProfileAvatarDataUrl(B().getState()?.profileAvatar),
          level:Math.max(1,Math.min(6,Number(B().getState()?.level)||1)),
          band:getActiveLevel()||'A1',
          streak:Math.max(0,Number(B().getState()?.streak)||0),
          totalAnswered:Math.max(0,Number(B().getState()?.totalAnswered)||0),
          totalCorrect:Math.max(0,Number(B().getState()?.totalCorrect)||0),
          dailyAttempts:Math.max(0,Number(B().getState()?.daily?.attempts)||0)
        };
        const res=await fetch(base+'/api/leaderboard/sync',{
          method:'POST',
          credentials:'include',
          headers:{'Content-Type':'application/json'},
          body:JSON.stringify(bodyPayload)
        });
        if(res&&res.ok){
          const j=await res.json();
          if(j&&j.ok&&Array.isArray(j.top100))data=j;
        }
      }
      if(!data){
        const gRes=await fetch(base+'/api/leaderboard/universal',{method:'GET',credentials:'include'});
        if(gRes&&gRes.ok){
          const gj=await gRes.json();
          if(gj&&gj.ok&&Array.isArray(gj.top100))data=gj;
        }
      }
    }catch(_){}
  }
  if(!data){
    if(opts.allowLocalFallback){
      data=computeLocalUniversalFallbackPayload();
    }else{
      return universalLeaderboardCache;
    }
  }
  universalLeaderboardCache=data;
  B().setUniversalLeaderboardLastSyncAt(now);
  if(data.me&&opts.triggerNotif!==false){
    pushDailyTopRankNotif(data.me,data.day,data.totalParticipants);
  }
  return data;
}
window.syncAndCheckUniversalLeaderboard=syncAndCheckUniversalLeaderboard;
function socialBoardTabsMarkup(){
  return `<div class="progress-tabs social-board-tabs" role="tablist">`+
    `<button type="button" class="progress-tab${onlineBoardTab==='universal'?' active':''}" role="tab" aria-selected="${onlineBoardTab==='universal'}" onclick="switchOnlineBoard('universal')" data-testid="board-tab-universal">${esc(FiezelI18n.t('univ.tab-universal'))}</button>`+
    `<button type="button" class="progress-tab${onlineBoardTab==='teman'?' active':''}" role="tab" aria-selected="${onlineBoardTab==='teman'}" onclick="switchOnlineBoard('teman')" data-testid="board-tab-friends">${FiezelI18n.t('social.board-friends-tab')}</button>`+
    `<button type="button" class="progress-tab${onlineBoardTab==='liga'?' active':''}" role="tab" aria-selected="${onlineBoardTab==='liga'}" onclick="switchOnlineBoard('liga')" data-testid="board-tab-league">${FiezelI18n.t('social.board-league-tab')}</button>`+
  `</div>`;
}
function univAvatarMarkup(r){
  const av=sanitizeProfileAvatarDataUrl(r?.avatarData);
  if(av)return `<span class="fz-univ-avatar" aria-hidden="true"><img src="${esc(av)}" alt=""></span>`;
  const ch=String(r?.displayName||r?.handle||'?').trim().charAt(0).toUpperCase()||'F';
  return `<span class="fz-univ-avatar" aria-hidden="true">${esc(ch)}</span>`;
}
function renderUniversalBoardFromData(data){
  const boardTabs=socialBoardTabsMarkup();
  const safeData=data||computeLocalUniversalFallbackPayload();
  const rows=Array.isArray(safeData.top100)?safeData.top100:[];
  const me=safeData.me||rows.find(r=>r.isMe)||null;
  const total=Math.max(rows.length,Number(safeData.totalParticipants)||1);
  const rankBadgeText=me
    ?(me.rank<=100?FiezelI18n.t('univ.my-rank-top100',{rank:me.rank}):FiezelI18n.t('univ.my-rank-general',{rank:me.rank,total}))
    :'—';
  const top3=rows.slice(0,3);
  const podiumIcons=['crown','trophy','star'];
  const podiumHtml=top3.length?`<div class="fz-univ-lb-podium" data-testid="universal-podium">${top3.map((r,idx)=>`<div class="fz-univ-podium-card is-rank-${idx+1}${r.isMe?' is-me':''}"><span class="fz-univ-rank-num">#${r.rank}</span>${univAvatarMarkup(r)}<div class="fz-univ-row-main"><b>${esc(r.displayName)}${r.isMe?` (${esc(FiezelI18n.t('univ.you'))})`:''}</b><small>@${esc(r.handle)} · ${esc(FiezelI18n.t('univ.meta-row',{band:r.band||'A1',streak:r.streakDays||0}))}</small></div><div style="display:flex;flex-direction:column;align-items:flex-end;gap:2px;"><span style="color:#D97706;">${fzIcon(podiumIcons[idx]||'trophy',18)}</span><span class="fz-univ-row-xp">${r.xpTotal} XP</span></div></div>`).join('')}</div>`:'';
  const restRows=rows.length>3?rows.slice(3):[];
  const listHtml=restRows.length?`<div class="fz-univ-list-grid" data-testid="universal-top100-list">${restRows.map(r=>`<div class="fz-univ-row${r.isMe?' is-me':''}" data-rank="${r.rank}"><span class="fz-univ-rank-num">#${r.rank}</span>${univAvatarMarkup(r)}<div class="fz-univ-row-main"><b>${esc(r.displayName)}${r.isMe?` · ${esc(FiezelI18n.t('univ.you'))}`:''}</b><small>@${esc(r.handle)} · ${esc(FiezelI18n.t('univ.meta-row',{band:r.band||'A1',streak:r.streakDays||0}))}${r.dailyXp>0?' · '+esc(FiezelI18n.t('univ.daily-plus',{xp:r.dailyXp})):''}</small></div><span class="fz-univ-row-xp">${r.xpTotal} XP</span></div>`).join('')}</div>`:'';
  return `${boardTabs}<div class="fz-univ-lb-wrap" data-testid="universal-leaderboard-panel"><div class="fz-univ-lb-hero"><div class="fz-univ-lb-hero-copy"><span class="fz-univ-lb-kicker">${fzIcon('trophy',14)} ${esc(FiezelI18n.t('univ.kicker',{day:safeData.day||studyDayKey(Date.now(),B().getState())}))}</span><h3>${esc(FiezelI18n.t('univ.title'))}</h3></div><div class="fz-univ-lb-me-pill"><small>${esc(FiezelI18n.t('univ.my-rank-label'))}</small><b data-testid="universal-my-rank">${esc(rankBadgeText)}</b></div></div>${podiumHtml}${listHtml}</div>`;
}
async function universalLeaderboardMarkup(){
  const freshCache=universalLeaderboardCache&&(Date.now()-B().getUniversalLeaderboardLastSyncAt()<45000);
  const data=freshCache
    ? universalLeaderboardCache
    : ((await syncAndCheckUniversalLeaderboard({force:false,allowLocalFallback:true,triggerNotif:true}))||computeLocalUniversalFallbackPayload());
  return renderUniversalBoardFromData(data);
}
function socialBoardRows(core,rows){
  if(!Array.isArray(rows)||!rows.length)return '';
  return rows.map((r,i)=>`<div class="social-boardrow${r.me?' social-row-me':''}"><span class="social-rank">${i+1}</span><span class="social-avatar" aria-hidden="true">${esc(String(r.handle||'?').charAt(0).toUpperCase())}</span><span class="social-board-handle">@${esc(r.handle)}${r.me?` <small>${FiezelI18n.t('social.you-label')}</small>`:''}</span>${r.band?`<span class="social-chip">${esc(r.band)}</span>`:''}<b class="social-pb">${Math.max(0,Number(r.pb)||0)} PB</b></div>`).join('');
}
function renderLeagueBoardFromRes(core,b){
  const boardTabs=socialBoardTabsMarkup();
  const cd=core.leagueCountdown(Date.now());
  const cdLine=`<p class="muted social-countdown"><i data-lucide="timer"></i> ${FiezelI18n.t('social.board-reset-countdown',{countdown:esc(cd.label)})}</p>`;
  if(b.error==='profile_required')return boardTabs+socialNeedProfileCard();
  if(!b.ok)return boardTabs+card(`<h3>${FiezelI18n.t('social.board-league-error')}</h3><p class="muted">${esc(b.message)}</p>`,'social-card');
  if(b.data?.optedIn!==true)return boardTabs+card(`<h3>${FiezelI18n.t('social.board-league-tab')}</h3>${cdLine}<p class="muted">${FiezelI18n.t('social.board-league-not-joined')}</p><div class="modal-actions"><button class="primary" onclick="switchOnlineBoard('teman')">${FiezelI18n.t('social.board-league-see-friends')}</button></div>`,'social-card');
  if(b.data?.leagueOpen!==true)return boardTabs+card(`<h3>${FiezelI18n.t('social.board-league-tab')}</h3>${cdLine}<p class="muted">${FiezelI18n.t('social.board-cohort-empty')}</p>`,'social-card');
  const rows=socialBoardRows(core,b.data?.rows);
  const meNote=b.data?.me==null?`<p class="muted">${FiezelI18n.t('social.board-private-mode')}</p>`:'';
  return boardTabs+card(`<h3>${FiezelI18n.t('social.board-league-tab')}</h3><p class="muted">${FiezelI18n.t('social.board-league-desc')}</p>${cdLine}${rows||`<div class="social-empty"><p class="muted">${FiezelI18n.t('social.board-cohort-quiet')}</p></div>`}${meNote}`,'social-card');
}
function renderFriendsBoardFromRes(core,b){
  const boardTabs=socialBoardTabsMarkup();
  const cd=core.leagueCountdown(Date.now());
  const cdLine=`<p class="muted social-countdown"><i data-lucide="timer"></i> ${FiezelI18n.t('social.board-reset-countdown',{countdown:esc(cd.label)})}</p>`;
  if(b.error==='profile_required')return boardTabs+socialNeedProfileCard();
  if(!b.ok)return boardTabs+card(`<h3>${FiezelI18n.t('social.board-friends-error')}</h3><p class="muted">${esc(b.message)}</p>`,'social-card');
  const rows=socialBoardRows(core,b.data?.rows);
  const meNote=b.data?.me==null?`<p class="muted">${FiezelI18n.t('social.board-friends-private')}</p>`:'';
  const empty=`<div class="social-empty"><p><b>${FiezelI18n.t('social.board-friends-empty-title')}</b></p><p class="muted">${FiezelI18n.t('social.board-friends-empty-body')}</p><div class="modal-actions"><button class="primary" onclick="switchOnlineTab('teman')"><i data-lucide="ticket"></i> ${FiezelI18n.t('social.board-invite-btn')}</button></div></div>`;
  return boardTabs+card(`<h3>${FiezelI18n.t('social.board-friends-desc')}</h3><p class="muted">${FiezelI18n.t('social.board-pb-desc')}</p>${cdLine}${rows||empty}${meNote}`,'social-card');
}
async function socialPapanMarkup(core){
  if(onlineBoardTab==='universal')return universalLeaderboardMarkup();
  if(onlineBoardTab==='liga'){
    const b=(_socialBoardLeagueCache&&Date.now()-_socialBoardLeagueAt<45000)?_socialBoardLeagueCache:await core.api.boardLeague();
    _socialBoardLeagueCache=b;_socialBoardLeagueAt=Date.now();
    return renderLeagueBoardFromRes(core,b);
  }
  const b=(_socialBoardFriendsCache&&Date.now()-_socialBoardFriendsAt<45000)?_socialBoardFriendsCache:await core.api.boardFriends();
  _socialBoardFriendsCache=b;_socialBoardFriendsAt=Date.now();
  return renderFriendsBoardFromRes(core,b);
}
/* ---------------------------------------------------------------- sakelar Mode Privat (Pengaturan) */
async function socialToggleHidden(input){
  const want=!!input?.checked;
  const core=socialCore();
  if(!core){if(input)input.checked=!want;showToast(FiezelI18n.t('social.not-loaded-toast'),'warn');return false}
  if(typeof navigator!=='undefined'&&navigator.onLine===false){if(input)input.checked=!want;showToast(FiezelI18n.t('social.offline-toggle-toast'),'warn');return false}
  const res=await core.api.optout(want);
  if(res.ok){if(B().getSocialProfileCache()?.flags)B().getSocialProfileCache().flags.boardHidden=want;socialSummaryAt=0;showToast(want?FiezelI18n.t('social.private-on-toast'):FiezelI18n.t('social.private-off-toast'));return true}
  if(input)input.checked=!want;
  showToast(res.error==='profile_required'?FiezelI18n.t('social.private-need-profile-toast'):res.message);
  return false;
}
window.socialToggleHidden=socialToggleHidden;
/* ---------------------------------------------------------------- kartu ringkas di Peta Belajar → Ringkasan */
// Kartu digambar SINKRON dari cache (render() tidak boleh menunggu jaringan); isi segarnya
// menyusul lewat refreshSocialSummaryCard yang menulis ulang innerHTML bila view masih sama.
function socialSummaryCardMarkup(){
  if(!socialCore())return '';
  setTimeout(refreshSocialSummaryCard,0);
  return `<div class="card social-card social-summary" id="socialSummaryCard">${socialSummaryBody()}</div>`;
}
function socialSummaryBody(){
  const c=socialSummaryCache;
  if(c?.kind==='profile')return `<h3>${FiezelI18n.t('social.summary-title')}</h3><div class="social-me"><span class="social-avatar" aria-hidden="true">${esc(String(c.handle||'?').charAt(0).toUpperCase())}</span><div><b>@${esc(c.handle)}</b><small class="muted">${FiezelI18n.t('social.summary-pb-weekly',{pb:c.pb==null?'—':c.pb})}</small></div></div><div class="modal-actions"><button class="primary" onclick="go('online')"><i data-lucide="users"></i> ${FiezelI18n.t('social.summary-open-btn')}</button></div>`;
  if(c?.kind==='cta')return `<h3>${FiezelI18n.t('social.summary-title')}</h3><p class="muted">${FiezelI18n.t('social.summary-create-prompt')}</p><div class="modal-actions"><button class="primary" onclick="go('online')"><i data-lucide="user-plus"></i> ${FiezelI18n.t('social.summary-create-btn')}</button></div>`;
  if(c?.kind==='offline')return `<h3>${FiezelI18n.t('social.summary-title')}</h3><p class="muted">${FiezelI18n.t('social.summary-offline')}</p>`;
  if(c?.kind==='off')return `<h3>${FiezelI18n.t('social.summary-title')}</h3><p class="muted">${FiezelI18n.t('social.summary-flag-off')}</p>`;
  return `<h3>${FiezelI18n.t('social.summary-title')}</h3><p class="muted">${FiezelI18n.t('social.summary-loading')}</p>`;
}
async function refreshSocialSummaryCard(){
  const core=socialCore();if(!core)return;
  if(socialSummaryCache&&Date.now()-socialSummaryAt<60000)return socialSummaryPaint();
  if(typeof navigator!=='undefined'&&navigator.onLine===false){socialSummaryCache={kind:'offline'};socialSummaryAt=Date.now();return socialSummaryPaint()}
  let flag='off';try{flag=await core.probeFlag()}catch(_){flag='off'}
  if(flag!=='on'){socialSummaryCache={kind:flag==='offline'?'offline':'off'};socialSummaryAt=Date.now();return socialSummaryPaint()}
  try{await core.ensureAnon()}catch(_){}
  const me=await core.api.profileMe();
  if(me.ok&&me.data?.profile){
    B().setSocialProfileCache(me.data.profile);
    const board=await core.api.boardFriends();
    let friends=[];try{const fr=await core.api.friends();if(fr.ok&&Array.isArray(fr.data?.friends))friends=fr.data.friends}catch(_){}
    /* Hitungan permintaan diambil di sini, sekali per penyegaran ringkasan, supaya
       tombol "Permintaan" di panel Home tahu ada berapa yang menunggu tanpa satu
       ronde jaringan sendiri tiap render. */
    try{await refreshFriendRequestCount()}catch(_){}
    socialSummaryCache={kind:'profile',handle:me.data.profile.handle,pb:board.ok&&board.data?.me?Number(board.data.me.pb)||0:null,friends};
  }else if(me.error==='profile_required')socialSummaryCache={kind:'cta'};
  else socialSummaryCache={kind:'off'};
  socialSummaryAt=Date.now();
  socialSummaryPaint();
}
function socialSummaryPaint(){const el=$('socialSummaryCard');if(el&&(B().getState().view==='online'||B().getState().view==='profile'||B().getState().view==='progress')){el.innerHTML=socialSummaryBody();enhanceUI()}const home=$('socialHomeSlot');if(home&&B().getState().view==='home'){home.innerHTML=socialHomeBody();enhanceUI()}updateTemanBadge()}
/* ---------------------------------------------------------------- pintu masuk Online & Teman di Home */
// Kenapa Home, bukan slot nav keenam: bottom nav lima slot itu hasil penataan yang disengaja
// (m029 FOCUS), dan di 390px slot keenam memampatkan labelnya. Kartu ini memakai pola launcher
// yang sama dengan learnerFlowHomeMarkup, jadi tidak ada bahasa tata letak baru.
//
// Bedanya dengan kartu ringkas di Peta Belajar: DI HOME kartu ini MENYEMBUNYIKAN DIRI saat
// jalur online mati (flag server off, atau perangkat offline). Peta Belajar boleh menjelaskan
// keadaan karena murid ke sana untuk memeriksa; Home dilewati setiap hari, dan pintu yang
// selalu buntu di sana melatih murid mengabaikan Home. Fail-closed: cache kosong = belum ada
// jawaban = belum ada pintu.
function socialHomeMarkup(){
  if(!socialCore())return '';
  setTimeout(refreshSocialSummaryCard,0);
  return `<div id="socialHomeSlot">${socialHomeBody()}</div>`;
}
function socialHomeBody(){
  const c=socialSummaryCache;
  const pendingInvite=socialPendingInvite();
  const unread=socialUnreadCount();
  const cls=learnerClassCode();
  const friends=c&&c.kind==='profile'&&Array.isArray(c.friends)?c.friends:[];
  const online=friends.filter(f=>f.studiedToday===true).length;
  let sub;
  if(!c)sub=FiezelI18n.t('social.summary-loading');
  else if(c.kind==='off'||c.kind==='offline')sub=FiezelI18n.t('social2.panel-sub-off');
  else if(c.kind==='cta')sub=FiezelI18n.t('social2.panel-sub-cta');
  else if(!friends.length)sub=FiezelI18n.t('social2.panel-sub-none');
  else sub=FiezelI18n.t('social2.panel-sub-friends',{count:friends.length,online});
  const canSocial=c&&c.kind==='profile';
  const avatars=friends.length?`<div class="fz2-friends" aria-hidden="true">${friends.slice(0,6).map(f=>`<span class="fz2-friend${f.studiedToday?' is-online':''}" title="@${esc(f.handle)}">${esc(String(f.handle||'?').charAt(0).toUpperCase())}</span>`).join('')}${friends.length>6?`<span class="fz2-friend fz2-friend-more">+${friends.length-6}</span>`:''}</div>`:'';
  const inviteBtn=pendingInvite&&pendingInvite.kind==='friend'?`<button type="button" class="fz2-act is-hot" onclick="socialHomeOpenInvite()" data-testid="home-social-invite"><i data-lucide="mail-open"></i><span>${FiezelI18n.t('social.home-pending-open')}</span></button>`:'';
  const badge=unread>0?`<span class="social-badge" aria-hidden="true">${unread>9?'9+':unread}</span>`:'';
  return `<section class="fz2-social card" data-testid="home-online-panel">
  <div class="fz2-social-head"><div><span class="eyebrow">${FiezelI18n.t('social2.panel-title')}</span><p class="fz2-social-sub">${esc(sub)}</p></div><button type="button" class="fz2-link" onclick="socialHomeOpenOnline()" data-testid="home-online-teman">${FiezelI18n.t('social2.open-friends')} <i data-lucide="arrow-right"></i>${badge}</button></div>
  ${avatars}
  <div class="fz2-acts">
    ${inviteBtn}
    ${canSocial&&B().getSocialRequestCount()>0?`<button type="button" class="fz2-act is-hot" onclick="openFriendRequestsModal()" data-testid="home-friend-requests"><i data-lucide="handshake"></i><span>${esc(FiezelI18n.t('social2.req-title'))} · ${esc(FiezelI18n.t('social2.req-count',{n:B().getSocialRequestCount()}))}</span></button>`:''}
    <button type="button" class="fz2-act" onclick="${canSocial?'openAddFriendModal()':'socialHomeOpenOnline()'}" data-testid="home-add-friend"><i data-lucide="user-plus"></i><span>${FiezelI18n.t('social2.add-friend')}</span></button>
    <button type="button" class="fz2-act${cls?' is-set':''}" onclick="openJoinClassModal()" data-testid="home-join-class"><i data-lucide="school"></i><span>${cls?esc(FiezelI18n.t('social2.class-current',{code:cls})):FiezelI18n.t('social2.join-class')}</span></button>
  </div>
</section>`;
}
/* ------------------------------------------------ tambah teman lewat ID + gabung kelas */
function learnerClassCode(){try{const r=JSON.parse(localStorage.getItem('fiezel-onboarding-v1')||'{}');return String(r.classCode||'').trim()}catch(_){return ''}}
function updateTopbarClassState(code){
  try{
    const c=(code!==undefined?String(code||''):(typeof learnerClassCode==='function'?learnerClassCode():'')).trim();
    const tagK=$('topKelasKuBrandTag')||document.querySelector('#topBrandKelasKu .kelasku-brand-tag');
    if(tagK){
      if(c){
        const textAktif=(self.FiezelI18n&&typeof self.FiezelI18n.t==='function'?self.FiezelI18n.t('kelas.status-aktif'):'');
        tagK.textContent=textAktif||'';
        tagK.classList.remove('is-unjoined','is-inactive');
      }else{
        const textBelum=(self.FiezelI18n&&typeof self.FiezelI18n.t==='function'?self.FiezelI18n.t('kelas.status-belum-terhubung'):'');
        tagK.textContent=textBelum||'';
        tagK.classList.add('is-unjoined','is-inactive');
      }
    }
    const clusterK=$('topKelasKuCluster');
    if(clusterK){
      const cBtnSel=clusterK.querySelector('.btn-class-selector');
      if(cBtnSel)cBtnSel.classList.toggle('is-unjoined',!c);
      const lbl=$('topKelasKuCodeLabel');
      if(lbl){
        const textPilih=(self.FiezelI18n&&typeof self.FiezelI18n.t==='function'?self.FiezelI18n.t('kelas.pilih-kelas'):'');
        lbl.textContent=c?(c+' ▾'):(textPilih?(textPilih+' ▾'):'▾');
      }
    }
  }catch(_){}
}
window.updateTopbarClassState=updateTopbarClassState;
function openAddFriendModal(){
  const me=B().getSocialProfileCache()?.handle?`<p class="fz2-myid" data-testid="my-social-id">${esc(FiezelI18n.t('social2.my-id',{handle:B().getSocialProfileCache().handle}))}</p>`:'';
  openModal(`<div class="modal-mark">${FiezelI18n.t('social2.panel-title')}</div><h2>${FiezelI18n.t('social2.add-title')}</h2><p class="muted">${FiezelI18n.t('social2.add-desc')}</p>${me}
    <label class="endpoint-label">${FiezelI18n.t('social2.add-label')}<input id="socialAddInput" type="text" maxlength="21" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="@nama_teman" data-testid="add-friend-input"></label>
    <div class="modal-actions"><button onclick="closeModal()">${FiezelI18n.t('coach.close-aria')}</button><button class="primary" id="socialAddBtn" onclick="socialAddByHandle()" data-testid="add-friend-submit"><i data-lucide="user-plus"></i> ${FiezelI18n.t('social2.add-btn')}</button></div>`);
  setTimeout(()=>{try{$('socialAddInput')?.focus()}catch(_){}},60);
}
window.openAddFriendModal=openAddFriendModal;

let _qrStream=null;
let _qrScanAnimId=null;
let _qrScanningActive=false;
let _qrOffscreenCanvas=null;
let _qrScanGen=0;
let _qrLastScannedText='';
let _qrLastScannedAt=0;

function stopQrScanner(){
  _qrScanGen++;
  _qrScanningActive=false;
  if(_qrScanAnimId){
    cancelAnimationFrame(_qrScanAnimId);
    _qrScanAnimId=null;
  }
  if(_qrStream){
    try{_qrStream.getTracks().forEach(t=>t.stop());}catch(_){}
    _qrStream=null;
  }
  const video=$('qrScanVideo');
  if(video){
    try{video.srcObject=null;}catch(_){}
  }
}
window.stopQrScanner=stopQrScanner;

if(typeof document!=='undefined'){
  try{
    document.addEventListener('visibilitychange',()=>{
      if(document.visibilityState==='hidden'){
        stopQrScanner();
      }
    });
  }catch(_){}
}

async function ensureQrDecoderLoaded(){
  if(typeof jsQR==='function'||(typeof window!=='undefined'&&typeof window.jsQR==='function'))return true;
  const lazy=typeof self!=='undefined'?(self.FiezelLazy||self.FiezelLazyLoader):(typeof window!=='undefined'?(window.FiezelLazy||window.FiezelLazyLoader):null);
  if(lazy&&typeof lazy.load==='function'){
    try{
      await lazy.load('qr');
      return typeof jsQR==='function'||(typeof window!=='undefined'&&typeof window.jsQR==='function');
    }catch(_){return false;}
  }
  return false;
}
window.ensureQrDecoderLoaded=ensureQrDecoderLoaded;

async function startQrVideoScan(){
  stopQrScanner();
  ensureQrDecoderLoaded();
  const currentGen=++_qrScanGen;
  const video=$('qrScanVideo');
  const fallback=$('fzQrCamFallback');
  const reticle=$('fzQrReticle');
  if(!video||!B().getModalOpen())return;

  if(!navigator?.mediaDevices?.getUserMedia){
    if(fallback)fallback.style.display='flex';
    if(reticle)reticle.style.display='none';
    enhanceUI();
    return;
  }

  try{
    const stream=await navigator.mediaDevices.getUserMedia({
      video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}},
      audio:false
    });
    if(currentGen!==_qrScanGen||!B().getModalOpen()||!$('qrScanVideo')){
      try{stream.getTracks().forEach(t=>t.stop());}catch(_){}
      return;
    }
    _qrStream=stream;
    video.srcObject=stream;
    await video.play().catch(()=>{});
    if(currentGen!==_qrScanGen||!B().getModalOpen()||!$('qrScanVideo')){
      try{stream.getTracks().forEach(t=>t.stop());}catch(_){}
      _qrStream=null;
      return;
    }
    _qrScanningActive=true;
    if(fallback)fallback.style.display='none';
    if(reticle)reticle.style.display='block';
    _qrScanAnimId=requestAnimationFrame(tickQrScan);
  }catch(err){
    if(currentGen!==_qrScanGen)return;
    console.warn('[Fiezel QR] Kamera tidak dapat dibuka:', err);
    if(fallback)fallback.style.display='flex';
    if(reticle)reticle.style.display='none';
    enhanceUI();
  }
}
window.startQrVideoScan=startQrVideoScan;

function tickQrScan(){
  if(!_qrScanningActive)return;
  const video=$('qrScanVideo');
  if(!video||!B().getModalOpen()){
    _qrScanningActive=false;
    return;
  }
  if(video.paused||video.ended){
    _qrScanAnimId=requestAnimationFrame(tickQrScan);
    return;
  }
  if(video.readyState>=video.HAVE_CURRENT_DATA){
    const vw=video.videoWidth,vh=video.videoHeight;
    if(vw>0&&vh>0){
      if(!_qrOffscreenCanvas)_qrOffscreenCanvas=document.createElement('canvas');
      const maxDim=640;
      let scale=1;
      if(vw>maxDim||vh>maxDim)scale=Math.min(maxDim/vw,maxDim/vh);
      const cw=Math.round(vw*scale);
      const ch=Math.round(vh*scale);
      _qrOffscreenCanvas.width=cw;
      _qrOffscreenCanvas.height=ch;
      const ctx=_qrOffscreenCanvas.getContext('2d',{willReadFrequently:true});
      ctx.drawImage(video,0,0,cw,ch);
      const imgData=ctx.getImageData(0,0,cw,ch);
      const decoder=typeof jsQR==='function'?jsQR:(typeof window.jsQR==='function'?window.jsQR:null);
      let code=null;
      if(decoder){
        code=decoder(imgData.data,cw,ch,{inversionAttempts:'dontInvert'});
      }
      if(code&&code.data){
        handleScannedQrResult(code.data);
        return;
      }
    }
  }
  _qrScanAnimId=requestAnimationFrame(tickQrScan);
}

function parseFriendHandleFromQr(text){
  if(!text)return null;
  const s=String(text).trim();
  const mUrl=s.match(/[?&]friend=@?([a-zA-Z0-9_]{3,20})(?:&|#|$)/i);
  if(mUrl)return mUrl[1].toLowerCase();
  const mDeep=s.match(/(?:^|\/)(?:app\/)?(?:#|\?)?friend\/@?([a-zA-Z0-9_]{3,20})(?:[/?#]|$)/i);
  if(mDeep)return mDeep[1].toLowerCase();
  const mAt=s.match(/(?:^|\s)@([a-zA-Z0-9_]{3,20})$/);
  if(mAt)return mAt[1].toLowerCase();
  if(/^[a-zA-Z0-9_]{3,20}$/.test(s))return s.toLowerCase();
  return null;
}
window.parseFriendHandleFromQr=parseFriendHandleFromQr;

function handleScannedQrResult(text){
  const now=Date.now();
  const raw=String(text||'').trim();
  if(raw&&raw===_qrLastScannedText&&now-_qrLastScannedAt<3000){
    return;
  }
  _qrLastScannedText=raw;
  _qrLastScannedAt=now;

  const myHandle=(B().getSocialProfileCache()?.handle||storedSocialHandle()||'').toLowerCase();
  const target=parseFriendHandleFromQr(text);
  if(!target){
    showToast(FiezelI18n.t('social3.scan-invalid'));
    return;
  }
  if(myHandle&&target===myHandle){
    showToast(FiezelI18n.t('social3.scan-self'));
    return;
  }
  try{if(feedbackSoundsOn())uiSfx('success')}catch(_){}
  stopQrScanner();
  closeModalNow();
  setTimeout(()=>socialFriendLinkSheet(target),160);
}
window.handleScannedQrResult=handleScannedQrResult;

async function handleQrFilePicked(event){
  const file=event?.target?.files?.[0];
  if(!file)return;
  try{
    const reader=new FileReader();
    reader.onload=function(e){
      const img=new Image();
      img.onload=async function(){
        const canvas=document.createElement('canvas');
        const nw=img.naturalWidth||img.width;
        const nh=img.naturalHeight||img.height;
        if(!nw||!nh){
          showToast(FiezelI18n.t('social3.scan-not-found'));
          return;
        }
        const maxDim=1024;
        let scale=1;
        if(nw>maxDim||nh>maxDim){
          scale=Math.min(maxDim/nw,maxDim/nh);
        }
        const cw=Math.round(nw*scale);
        const ch=Math.round(nh*scale);
        canvas.width=cw;
        canvas.height=ch;
        const ctx=canvas.getContext('2d');
        ctx.drawImage(img,0,0,cw,ch);
        const imgData=ctx.getImageData(0,0,cw,ch);
        await ensureQrDecoderLoaded();
        const decoder=typeof jsQR==='function'?jsQR:(typeof window.jsQR==='function'?window.jsQR:null);
        let code=null;
        if(decoder){
          code=decoder(imgData.data,cw,ch,{inversionAttempts:'attemptBoth'});
        }
        if(code&&code.data){
          handleScannedQrResult(code.data);
        }else{
          showToast(FiezelI18n.t('social3.scan-not-found'));
        }
      };
      img.onerror=function(){
        showToast(FiezelI18n.t('social3.scan-not-found'));
      };
      img.src=e.target.result;
    };
    reader.readAsDataURL(file);
  }catch(err){
    console.error('[Fiezel QR] Galat pemrosesan galeri:', err);
    showToast(FiezelI18n.t('social3.scan-not-found'));
  }
  if(event?.target)event.target.value='';
}
window.handleQrFilePicked=handleQrFilePicked;

async function openFriendConnectModal(initialTab='scan'){
  try{if(feedbackSoundsOn())uiSfx('click')}catch(_){}
  if(initialTab==='scan')ensureQrDecoderLoaded();
  const handle=B().getSocialProfileCache()?.handle||storedSocialHandle()||'murid';
  let activeTab=initialTab;

  function renderModalBody(){
    const qr=socialQrCore();
    let qrSvg='';
    try{qrSvg=qr?qr.svg(socialProfileUrl(handle),{px:135,level:'M',label:'QR @'+handle}):'';}catch(_){qrSvg='';}
    const reqCount=Number(B().getSocialRequestCount())||0;

    let modalTitle=FiezelI18n.t('social3.scan-title','Pindai QR Teman');
    let modalDesc=FiezelI18n.t('social3.scan-desc','Arahkan kamera ke QR teman atau pilih file dari galeri.');
    if(activeTab==='my-qr'){
      modalTitle=FiezelI18n.t('social3.qr-title','Kode QR & ID Profil');
      modalDesc=FiezelI18n.t('social3.qr-desc','Minta teman memindai QR ini atau cari ID kamu.');
    }else if(activeTab==='invite'){
      modalTitle=FiezelI18n.t('social2.add-title','Tambah Teman');
      modalDesc=FiezelI18n.t('social2.add-desc','Ketik ID teman untuk mengirim undangan.');
    }else if(activeTab==='requests'){
      modalTitle=FiezelI18n.t('social3.req-section-title','Permintaan Masuk');
      modalDesc=FiezelI18n.t('social3.req-section-desc','Terima untuk mulai berteman.');
    }

    let bodyHtml='';
    if(activeTab==='scan'){
      bodyHtml=`
        <div style="display:flex;flex-direction:column;align-items:center;gap:8px;padding:2px 0;">
          <div class="fz-qr-scanner-box" id="fzQrScannerBox" data-testid="qr-scanner-box">
            <video id="qrScanVideo" class="fz-qr-video" playsinline autoplay muted></video>
            <div class="fz-qr-reticle" id="fzQrReticle">
              <div class="fz-qr-corner fz-qr-corner-tl"></div>
              <div class="fz-qr-corner fz-qr-corner-tr"></div>
              <div class="fz-qr-corner fz-qr-corner-bl"></div>
              <div class="fz-qr-corner fz-qr-corner-br"></div>
              <div class="fz-qr-laser"></div>
            </div>
            <div class="fz-qr-cam-fallback" id="fzQrCamFallback" style="display:none;">
              <i data-lucide="camera" style="width:30px;height:30px;color:#64748B;"></i>
              <p style="font-size:11px;line-height:1.3;margin:0;color:#CBD5E1;">${FiezelI18n.t('social3.scan-cam-err','Kamera belum aktif.')}</p>
            </div>
          </div>
          <input type="file" id="qrFileInput" accept="image/*" style="display:none;" onchange="handleQrFilePicked(event)">
          <button type="button" class="btn-scan-gallery" onclick="$('qrFileInput')?.click()" data-testid="qr-gallery-btn" style="display:flex;align-items:center;justify-content:center;gap:6px;width:100%;max-width:260px;padding:8px 12px;border-radius:10px;background:#F8FAFC;border:1.5px solid #CBD5E1;color:#0F172A !important;font-weight:700;font-size:12px;cursor:pointer;">
            <i data-lucide="image" style="width:15px;height:15px;color:#0284C7;"></i> ${FiezelI18n.t('social3.scan-from-gallery','Pilih dari Galeri Foto')}
          </button>
        </div>
      `;
    }else if(activeTab==='my-qr'){
      bodyHtml=`
        <div style="display:flex;flex-direction:column;align-items:center;gap:6px;padding:2px 0;">
          <div class="fz3-qr" data-testid="profile-qr" style="padding:8px;background:#FFF;border:2px solid #E2E8F0;border-radius:14px;box-shadow:0 4px 12px rgba(0,0,0,0.06);display:flex;justify-content:center;">
            ${qrSvg||`<p class="muted">${FiezelI18n.t('social3.qr-unavailable','Kode QR belum tersedia')}</p>`}
          </div>
          <div style="display:flex;align-items:center;gap:6px;">
            <span class="fz2-myid" style="font-size:14px;font-weight:800;color:#0F172A;font-family:monospace;">@${esc(handle)}</span>
            <button type="button" class="btn-copy-code" onclick="socialCopyId()" data-testid="copy-id-btn" style="padding:3px 8px;font-size:10.5px;font-weight:700;border-radius:7px;">
              <i data-lucide="copy" style="width:11px;height:11px;vertical-align:-1px;margin-right:2px;"></i> ${FiezelI18n.t('social3.copy-id','Salin ID')}
            </button>
          </div>
          <div style="display:flex;gap:6px;width:100%;max-width:260px;margin-top:2px;">
            <button type="button" onclick="socialDownloadQr()" style="flex:1;padding:7px 8px;font-size:11.5px;font-weight:700;border-radius:9px;background:#F1F5F9;border:1px solid #CBD5E1;color:#334155;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:4px;">
              <i data-lucide="download" style="width:12px;height:12px;"></i> ${FiezelI18n.t('social3.download-qr','Unduh QR')}
            </button>
            <button type="button" class="primary" onclick="socialShareProfile()" style="flex:1;padding:7px 8px;font-size:11.5px;font-weight:700;border-radius:9px;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:4px;">
              <i data-lucide="share-2" style="width:12px;height:12px;"></i> ${FiezelI18n.t('social3.share-profile','Bagikan')}
            </button>
          </div>
        </div>
      `;
    }else if(activeTab==='invite'){
      bodyHtml=`
        <div style="display:flex;flex-direction:column;gap:8px;padding:2px 0;">
          <label class="endpoint-label" style="display:flex;flex-direction:column;gap:4px;font-size:11.5px;font-weight:700;color:#CBD5E1;">
            ${FiezelI18n.t('social3.handle-label','ID Teman (Handle)')}
            <input id="connectFriendInput" type="text" maxlength="21" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="@nama_teman" style="padding:9px 12px;border-radius:10px;border:1.5px solid #CBD5E1;font-size:13.5px;background:#FFF;color:#0F172A !important;font-family:monospace;" onkeydown="if(event.key==='Enter')socialAddByInput()">
          </label>
          <button class="primary" id="btnConnectFriendSubmit" type="button" onclick="socialAddByInput()" style="padding:9px;font-size:12.5px;font-weight:800;border-radius:10px;display:flex;align-items:center;justify-content:center;gap:5px;">
            <i data-lucide="user-plus" style="width:14px;height:14px;"></i> ${t('social2.add-btn','Tambahkan')}
          </button>
          <div style="display:flex;align-items:center;gap:8px;padding:8px 10px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.12);border-radius:10px;font-size:11px;color:#CBD5E1;">
            <i data-lucide="qr-code" style="width:14px;height:14px;color:#38BDF8;flex-shrink:0;"></i>
            <span>${FiezelI18n.t('social3.find-hint','Minta teman memindai QR atau cari lewat ID kalian.')}</span>
          </div>
        </div>
      `;
    }else if(activeTab==='requests'){
      bodyHtml=`
        <div style="display:flex;flex-direction:column;gap:8px;padding:2px 0;">
          <div id="connectRequestsList" style="display:flex;flex-direction:column;gap:6px;min-height:70px;">
            <p class="muted" style="text-align:center;padding:12px 0;font-size:12px;">${t('social.loading','Memuat...')}</p>
          </div>
        </div>
      `;
    }

    return `
      <div class="modal-mark" style="font-size:0.68rem;letter-spacing:0.12em;margin-bottom:2px;">${FiezelI18n.t('social2.panel-title','TEMAN & KOMUNITAS')}</div>
      <h2 style="font-size:1.2rem;margin:2px 0 4px;font-weight:800;letter-spacing:-0.02em;">${modalTitle}</h2>
      <p class="muted" style="font-size:11.5px;margin:0 0 8px;line-height:1.3;">${modalDesc}</p>

      <div class="connect-segmented-nav" style="display:flex;gap:3px;background:rgba(255,255,255,0.08);padding:3px;border-radius:10px;margin-bottom:8px;">
        <button type="button" onclick="window._switchConnectModalTab('scan')" style="flex:1;padding:6px 2px;font-size:10px;font-weight:800;border-radius:8px;border:none;cursor:pointer;background:${activeTab==='scan'?'#FFC800 !important':'transparent !important'};color:${activeTab==='scan'?'#1B1418 !important':'#94A3B8 !important'};box-shadow:${activeTab==='scan'?'0 2px 8px rgba(255,200,0,0.3)':'none'};display:flex;align-items:center;justify-content:center;gap:3px;overflow:hidden;white-space:nowrap;">
          <i data-lucide="camera" style="width:11px;height:11px;flex-shrink:0;"></i> ${FiezelI18n.t('social3.scan-btn','Pindai')}
        </button>
        <button type="button" onclick="window._switchConnectModalTab('my-qr')" style="flex:1;padding:6px 2px;font-size:10px;font-weight:800;border-radius:8px;border:none;cursor:pointer;background:${activeTab==='my-qr'?'#FFC800 !important':'transparent !important'};color:${activeTab==='my-qr'?'#1B1418 !important':'#94A3B8 !important'};box-shadow:${activeTab==='my-qr'?'0 2px 8px rgba(255,200,0,0.3)':'none'};display:flex;align-items:center;justify-content:center;gap:3px;overflow:hidden;white-space:nowrap;">
          <i data-lucide="qr-code" style="width:11px;height:11px;flex-shrink:0;"></i> ${FiezelI18n.t('social3.tab-id-qr','ID & QR')}
        </button>
        <button type="button" onclick="window._switchConnectModalTab('invite')" style="flex:1;padding:6px 2px;font-size:10px;font-weight:800;border-radius:8px;border:none;cursor:pointer;background:${activeTab==='invite'?'#FFC800 !important':'transparent !important'};color:${activeTab==='invite'?'#1B1418 !important':'#94A3B8 !important'};box-shadow:${activeTab==='invite'?'0 2px 8px rgba(255,200,0,0.3)':'none'};display:flex;align-items:center;justify-content:center;gap:3px;overflow:hidden;white-space:nowrap;">
          <i data-lucide="user-plus" style="width:11px;height:11px;flex-shrink:0;"></i> ${FiezelI18n.t('social3.tab-add-id','Tambah ID')}
        </button>
        <button type="button" onclick="window._switchConnectModalTab('requests')" style="flex:1;padding:6px 2px;font-size:10px;font-weight:800;border-radius:8px;border:none;cursor:pointer;background:${activeTab==='requests'?'#FFC800 !important':'transparent !important'};color:${activeTab==='requests'?'#1B1418 !important':'#94A3B8 !important'};box-shadow:${activeTab==='requests'?'0 2px 8px rgba(255,200,0,0.3)':'none'};display:flex;align-items:center;justify-content:center;gap:3px;overflow:hidden;white-space:nowrap;">
          <i data-lucide="bell" style="width:11px;height:11px;flex-shrink:0;"></i> ${FiezelI18n.t('social3.tab-requests','Terima')} <span id="connectBadgeCount" style="background:#EF4444;color:#FFF;border-radius:99px;padding:0 3px;font-size:9px;font-weight:800;display:${reqCount>0?'inline-block':'none'};">${reqCount>0?reqCount:''}</span>
        </button>
      </div>

      <div id="connectModalBodyContent">${bodyHtml}</div>
      <div class="modal-actions" style="margin-top:8px;"><button type="button" style="padding:8px 14px;font-size:12px;min-height:36px;" onclick="stopQrScanner();closeModal();">${t('coach.close-aria','Tutup')}</button></div>
    `;
  }

  window._switchConnectModalTab=async(t)=>{
    try{stopQrScanner()}catch(_){}
    activeTab=t;
    if(t==='scan')ensureQrDecoderLoaded();
    const panel=$('modalPanel');
    if(panel){
      panel.classList.add('modal-connect-panel');
      panel.innerHTML=renderModalBody();
      enhanceUI();
      if(t==='scan'){await startQrVideoScan();}
      else if(t==='requests'){await loadConnectRequests();}
      else if(t==='invite'){setTimeout(()=>{$('connectFriendInput')?.focus()},60);}
    }
  };

  openModal(renderModalBody());
  $('modalPanel')?.classList.add('modal-connect-panel');
  try{
    refreshFriendRequestCount(false).then(cnt=>{
      const c=Number(cnt)||0;
      const b=$('connectBadgeCount');
      if(b){
        b.textContent=c>0?String(c):'';
        b.style.display=c>0?'inline-block':'none';
      }
    }).catch(()=>{});
  }catch(_){}

  if(initialTab==='scan'){await startQrVideoScan();}
  else if(initialTab==='requests'){await loadConnectRequests();}
  else if(initialTab==='invite'){setTimeout(()=>{$('connectFriendInput')?.focus()},60);}
}
window.openFriendConnectModal=openFriendConnectModal;

function openQrScanner(){
  return openFriendConnectModal('scan');
}
window.openQrScanner=openQrScanner;

async function socialAddByInput(){
  const core=socialCore();if(!core)return;
  const raw=String($('connectFriendInput')?.value||'').trim().replace(/^@/,'').toLowerCase();
  if(!raw)return showToast(t('social2.add-empty','Ketik ID teman terlebih dahulu.'));
  const myHandle=(B().getSocialProfileCache()?.handle||storedSocialHandle()||'').toLowerCase();
  if(myHandle&&raw===myHandle){
    showToast(FiezelI18n.t('social3.scan-self')||'Tidak bisa menambahkan akun sendiri sebagai teman.');
    return;
  }
  const btn=$('btnConnectFriendSubmit');if(btn)btn.disabled=true;
  try{
    const res=await core.api.friendAdd(raw);
    if(res.ok){
      const h=res.data?.friend?.handle||raw;
      showToast(FiezelI18n.t(res.data?.status==='friends'?'social2.add-ok':'social2.add-pending',{handle:h}));
      socialSummaryAt=0;
      try{socialMicroMoment('friend')}catch(_){}
      try{broadcastSocialSync('friend_added',{handle:h})}catch(_){}
      closeModal();
      if(B().getState().view==='online'||B().getState().view==='profile')render();
      return;
    }
    showToast(res.error==='code_invalid'||res.status===400?t('social2.add-invalid','ID teman tidak ditemukan.'):res.message);
  }finally{
    if(btn)btn.disabled=false;
  }
}
window.socialAddByInput=socialAddByInput;

async function loadConnectRequests(){
  const core=socialCore(),box=$('connectRequestsList');if(!core||!box)return;
  const res=await core.api.friendRequests();
  const list=res.ok&&Array.isArray(res.data?.requests)?res.data.requests:[];
  notifCachedRequests=list;
  B().setSocialRequestCount(list.length);
  updateTemanBadge();
  refreshNotifBadge();
  if(!list.length){
    box.innerHTML=`
      <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;padding:20px 0;text-align:center;gap:6px;">
        <i data-lucide="check-circle-2" style="width:26px;height:26px;color:#10B981;"></i>
        <span style="font-size:13px;font-weight:800;color:#F8FAFC !important;">${t('social2.req-empty','Belum ada permintaan teman yang menunggu.')}</span>
      </div>
    `;
  }else{
    box.innerHTML=list.map(r=>{
      const h=esc(String(r.handle||''));
      const name=esc(String(r.displayName||r.handle||''));
      return `
        <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 12px;background:#F8FAFC;border:1.5px solid #E2E8F0;border-radius:14px;gap:8px;">
          <div style="display:flex;align-items:center;gap:8px;min-width:0;">
            <span class="social-avatar" style="width:30px;height:30px;border-radius:50%;background:#0284C7;color:#FFF;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;">${h.charAt(0).toUpperCase()}</span>
            <div style="display:flex;flex-direction:column;min-width:0;">
              <b style="font-size:12.5px;color:#0F172A;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${name}</b>
              <small style="font-size:11px;color:#64748B;">@${h}</small>
            </div>
          </div>
          <div style="display:flex;gap:6px;flex-shrink:0;">
            <button type="button" class="text-button" onclick="decideFriendRequestInModal('${h}',false)" data-testid="reject-${h}" style="padding:5px 8px;font-size:11px;font-weight:700;">${t('social2.req-reject','Tolak')}</button>
            <button type="button" class="primary" onclick="decideFriendRequestInModal('${h}',true)" data-testid="accept-${h}" style="padding:5px 10px;font-size:11px;font-weight:800;border-radius:8px;">${t('social2.req-accept','Terima')}</button>
          </div>
        </div>
      `;
    }).join('');
  }
  enhanceUI();
}
window.loadConnectRequests=loadConnectRequests;

async function decideFriendRequestInModal(handle,accept){
  await decideFriendRequest(handle,accept);
  await loadConnectRequests();
}
window.decideFriendRequestInModal=decideFriendRequestInModal;
async function socialAddByHandle(){
  const core=socialCore();if(!core)return;
  const raw=String($('socialAddInput')?.value||'').trim().replace(/^@/,'').toLowerCase();
  if(!raw)return showToast(FiezelI18n.t('social2.add-empty'));
  const myHandle=(B().getSocialProfileCache()?.handle||storedSocialHandle()||'').toLowerCase();
  if(myHandle&&raw===myHandle){
    showToast(FiezelI18n.t('social3.scan-self')||'Tidak bisa menambahkan akun sendiri sebagai teman.');
    return;
  }
  const btn=$('socialAddBtn');if(btn)btn.disabled=true;
  try{
    const res=await core.api.friendAdd(raw);
    if(res.ok){
      const h=res.data?.friend?.handle||raw;
      showToast(FiezelI18n.t(res.data?.status==='friends'?'social2.add-ok':'social2.add-pending',{handle:h}));
      socialSummaryAt=0;
      closeModal();
      try{socialMicroMoment('friend')}catch(_){}
      try{broadcastSocialSync('friend_added',{handle:h})}catch(_){}
      if(B().getState().view==='online')renderOnlineTab();else refreshSocialSummaryCard();
      return;
    }
    showToast(res.error==='code_invalid'||res.status===400?FiezelI18n.t('social2.add-invalid'):res.message);
  }finally{
    if(btn)btn.disabled=false;
  }
}
window.socialAddByHandle=socialAddByHandle;
/* ---------------------------------------------- permintaan teman: terima / tolak ------
   Menambah teman lewat ID hanya MENGIRIM permintaan; pertemanan baru terjadi kalau
   yang diminta menekan Terima di sini. Hitungannya diambil bersama ringkasan sosial
   supaya tombolnya cuma muncul ketika memang ada yang menunggu - kalau tidak, ia
   hanya menambah satu tombol mati di panel yang sudah padat. */
let notifCachedRequests=(()=>{
  try{
    const saved=JSON.parse(localStorage.getItem('fz_notif_cached_requests')||'[]');
    if(Array.isArray(saved)){B().setSocialRequestCount(saved.length);return saved;}
  }catch(_){}
  return [];
})();
function saveNotifCachedRequests(list){
  notifCachedRequests=Array.isArray(list)?list:[];
  B().setSocialRequestCount(notifCachedRequests.length);
  try{localStorage.setItem('fz_notif_cached_requests',JSON.stringify(notifCachedRequests))}catch(_){}
}
try{Object.defineProperty(window,'notifCachedRequests',{get:()=>notifCachedRequests,set:(v)=>saveNotifCachedRequests(v),configurable:true})}catch(_){}
let _lastFriendReqPollAt=0;
const FRIEND_REQ_MIN_GAP_MS=60000;
async function refreshFriendRequestCount(force){
  const core=socialCore();if(!core)return B().getSocialRequestCount();
  const now=Date.now();
  if(!force&&(now-_lastFriendReqPollAt<FRIEND_REQ_MIN_GAP_MS)){
    return B().getSocialRequestCount();
  }
  _lastFriendReqPollAt=now;
  try{
    const res=await core.api.friendRequests();
    if(res.ok&&Array.isArray(res.data?.requests)){
      saveNotifCachedRequests(res.data.requests);
    }else if(res.error==='profile_required'){
      saveNotifCachedRequests([]);
    }
  }catch(_){}
  try{updateTemanBadge();refreshNotifBadge()}catch(_){}
  return B().getSocialRequestCount();
}
window.refreshFriendRequestCount=refreshFriendRequestCount;
function friendRequestRow(r){
  const h=esc(String(r.handle||''));
  const name=esc(String(r.displayName||r.handle||''));
  return `<div class="social-request-row" data-testid="friend-request-${h}">
    <span class="social-avatar" aria-hidden="true">${esc(String(r.handle||'?').charAt(0).toUpperCase())}</span>
    <div class="social-request-who"><b>${name}</b><small>@${h}</small></div>
    <div class="social-request-acts">
      <button type="button" class="text-button" onclick="decideFriendRequest('${h}',false)" data-testid="reject-${h}">${FiezelI18n.t('social2.req-reject')}</button>
      <button type="button" class="primary" onclick="decideFriendRequest('${h}',true)" data-testid="accept-${h}">${FiezelI18n.t('social2.req-accept')}</button>
    </div>
  </div>`;
}
async function openFriendRequestsModal(){
  const core=socialCore();if(!core)return;
  openModal(`<div class="modal-mark">${FiezelI18n.t('social2.panel-title')}</div><h2>${FiezelI18n.t('social2.req-title')}</h2>
    <div id="socialRequestList"><p class="muted">${FiezelI18n.t('social2.req-loading')}</p></div>
    <div class="modal-actions"><button onclick="closeModal()">${FiezelI18n.t('coach.close-aria')}</button></div>`);
  await renderFriendRequests();
}
window.openFriendRequestsModal=openFriendRequestsModal;
async function renderFriendRequests(){
  const core=socialCore(),box=$('socialRequestList');if(!core||!box)return;
  const res=await core.api.friendRequests();
  const list=res.ok&&Array.isArray(res.data?.requests)?res.data.requests:[];
  saveNotifCachedRequests(list);
  try{updateTemanBadge();refreshNotifBadge()}catch(_){}
  box.innerHTML=list.length?list.map(friendRequestRow).join(''):`<p class="muted">${FiezelI18n.t('social2.req-empty')}</p>`;
  try{enhanceUI()}catch(_){}
}
let decideFriendBusy=false;
async function decideFriendRequest(handle,accept){
  if(decideFriendBusy)return;
  const core=socialCore();if(!core)return;
  const h=String(handle||'').trim().replace(/^@/,'').toLowerCase();
  if(!h)return;
  decideFriendBusy=true;
  const btns=document.querySelectorAll(`[data-testid="reject-${h}"], [data-testid="accept-${h}"], [data-testid="notif-reject-${h}"], [data-testid="notif-accept-${h}"]`);
  btns.forEach(b=>{try{b.disabled=true}catch(_){}});
  try{
    const res=accept?await core.api.friendAccept(h):await core.api.friendReject(h);
    if(!res.ok)return showToast(res.error==='code_invalid'||res.status===400?FiezelI18n.t('social2.add-invalid'):res.message);
    showToast(FiezelI18n.t(accept?'social2.req-accepted':'social2.req-rejected',{handle:h}));
    socialSummaryAt=0;
    saveNotifCachedRequests(notifCachedRequests.filter(x=>String(x&&x.handle||'').toLowerCase()!==h));
    await renderFriendRequests();
    updateTemanBadge();
    refreshNotifBadge();
    if(accept){try{socialMicroMoment('friend')}catch(_){}}
    if(B().getState().view==='home')render();
    try{broadcastSocialSync('friend_request_decided',{handle:h,accept:accept})}catch(_){}
  }finally{
    decideFriendBusy=false;
    btns.forEach(b=>{try{b.disabled=false}catch(_){}});
  }
}
window.decideFriendRequest=decideFriendRequest;
/* ============================ SISTEM PERTEMANAN ala LINE (SLOT 7) ============================
   Kartu ID pribadi + Kode QR profil, deteksi tautan masuk ?friend=@handle, kotak permintaan
   teman di tab Teman, lencana angka pada tab, dan tombol "Ajak Main Suara" ke Panggung Suara
   (SLOT 13). Seluruh panggilan jaringan lewat core.api.* (fiezel-social.js) - blok ini UI +
   kait saja. Naskah: seluruhnya tanpa tanda hubung, dwibahasa lewat kunci social3.* / social2.*.
   Kode QR dirakit features/social/fiezel-qr.js (SVG murni, tanpa pustaka pihak ketiga). */
function socialQrCore(){try{return self.FiezelQr||null}catch(_){return null}}
/** URL profil kanonik: https://fiezel.my.id/app/?friend=@handle (spec owner).
 *  Handle divalidasi a-z 0-9 _ saja, jadi '@' ditulis APA ADANYA (bukan %40) supaya
 *  tautan yang dipindai tetap terbaca manusia saat dibuka atau disalin. */
function socialProfileUrl(handle){
  const h=String(handle||'').replace(/^@/,'').trim().toLowerCase();
  const host='fiezel.'+'my.id';
  return h?('https://'+host+'/app/?friend=@'+h):'';
}
window.socialProfileUrl=socialProfileUrl;
function socialCopyWithFallback(text,doneKey,failKey,params){
  const finish=()=>showToast(FiezelI18n.t(doneKey),'success');
  const fail=()=>showToast(FiezelI18n.t(failKey,params||{}));
  try{
    const p=navigator.clipboard?.writeText?.(text);
    if(p&&typeof p.then==='function'){p.then(finish).catch(fail);return true}
    if(p!==undefined){finish();return true}
  }catch(_){}
  fail();return false;
}
function socialCopyId(){
  const handle=effectiveLearnerSocialHandle();
  if(!handle)return false;
  return socialCopyWithFallback(handle,'social3.copy-id-done','social3.copy-id-fail',{handle});
}
window.socialCopyId=socialCopyId;
function openProfileQr(){
  let handle=effectiveLearnerSocialHandle();
  if(!handle)return showToast(FiezelI18n.t('social3.qr-need-profile','Profil sosial belum terdaftar.'));
  const qr=socialQrCore();
  if(!qr)return showToast(FiezelI18n.t('social3.qr-fail','Gagal membuat kode QR.'));
  let svg='';
  try{svg=qr.svg(socialProfileUrl(handle),{px:140,level:'M',label:FiezelI18n.t('social3.qr-aria',{handle})})}catch(_){svg=''}
  if(!svg)return showToast(FiezelI18n.t('social3.qr-fail','Gagal membuat kode QR.'));
  openModal(`<div class="modal-mark" style="font-size:0.68rem;letter-spacing:0.12em;margin-bottom:2px;">${FiezelI18n.t('social3.link-mark','KARTU PROFIL')}</div><h2 style="font-size:1.25rem;margin:2px 0 4px;font-weight:800;letter-spacing:-0.02em;">${FiezelI18n.t('social3.qr-title','Kode QR & ID Profil')}</h2><p class="muted" style="font-size:11.5px;margin:0 0 8px;line-height:1.3;">${FiezelI18n.t('social3.qr-desc','Minta teman memindai QR ini atau cari ID kamu.')}</p><div class="fz3-qr" data-testid="profile-qr" style="padding:8px;background:#FFF;border:2px solid #E2E8F0;border-radius:14px;box-shadow:0 4px 12px rgba(0,0,0,0.06);display:inline-flex;margin:4px auto;">${svg}</div><p class="fz2-myid" data-testid="profile-qr-id" style="font-size:14px;font-weight:800;color:#0F172A;font-family:monospace;margin:6px 0;">@${esc(handle)}</p><div class="modal-actions" style="margin-top:8px;display:flex;gap:6px;width:100%;max-width:280px;margin-left:auto;margin-right:auto;"><button type="button" style="flex:1;padding:7px 8px;font-size:11.5px;min-height:36px;" onclick="closeModal()">${FiezelI18n.t('coach.close-aria','Tutup')}</button><button type="button" style="flex:1;padding:7px 8px;font-size:11.5px;min-height:36px;" onclick="socialDownloadQr()"><i data-lucide="download" style="width:12px;height:12px;"></i> ${FiezelI18n.t('social3.qr-download','Unduh')}</button><button type="button" class="primary" style="flex:1;padding:7px 8px;font-size:11.5px;min-height:36px;" onclick="socialShareProfile()"><i data-lucide="share-2" style="width:12px;height:12px;"></i> ${FiezelI18n.t('social3.qr-share','Bagikan')}</button></div>`);
  $('modalPanel')?.classList.add('modal-connect-panel');
  try{socialMicroMoment('profile')}catch(_){}
  return true;
}
window.openProfileQr=openProfileQr;
function socialDownloadQr(){
  const handle=B().getSocialProfileCache()?.handle||storedSocialHandle();if(!handle)return false;
  const qr=socialQrCore();if(!qr)return false;
  try{
    const svg=qr.svg(socialProfileUrl(handle),{level:'M',label:'QR @'+handle});
    const blob=new Blob([svg],{type:'image/svg+xml;charset=utf-8'});
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);a.download='fiezel-'+String(handle)+'-qr.svg';
    document.body.appendChild(a);a.click();document.body.removeChild(a);
    setTimeout(()=>{try{URL.revokeObjectURL(a.href)}catch(_){}},2000);
    showToast(FiezelI18n.t('social3.qr-share-done'),'success');
    return true;
  }catch(_){return false}
}
window.socialDownloadQr=socialDownloadQr;
function socialShareProfile(){
  const handle=B().getSocialProfileCache()?.handle||storedSocialHandle();if(!handle)return false;
  const url=socialProfileUrl(handle);
  const body=FiezelI18n.t('social3.qr-share-body');
  try{
    if(typeof navigator!=='undefined'&&typeof navigator.share==='function'){
      navigator.share({title:'FIEZEL',text:body,url}).catch(()=>{});return true;
    }
  }catch(_){}
  return socialCopyWithFallback(body+' '+url,'social3.qr-share-done','social3.qr-share-fail',{tautan:url});
}
window.socialShareProfile=socialShareProfile;
/* ---------------------------------------------------------------- tautan masuk ?friend=@handle */
function cleanFriendUrl(){
  try{
    if(typeof location!=='undefined'&&location.search.indexOf('friend=')>=0){
      const u=new URL(location.href);
      u.searchParams.delete('friend');
      if(typeof history!=='undefined'&&history.replaceState){
        history.replaceState(null,'',u.pathname+(u.search?u.search:'')+u.hash);
      }
    }
  }catch(_){}
}
window.cleanFriendUrl=cleanFriendUrl;

function socialFriendParam(){
  try{const raw=String(new URLSearchParams(location.search).get('friend')||'').trim();return raw.replace(/^@/,'').toLowerCase()}catch(_){return ''}
}
window.socialFriendParam=socialFriendParam;
/** Dipanggil dari openApp() sesudah socialInviteBoot. Fail-closed: handle tidak sah = diam. */
function friendLinkBoot(){
  const core=socialCore();if(!core)return false;
  const handle=socialFriendParam();
  if(!handle)return false;
  cleanFriendUrl();
  const v=core.validateHandle(handle);
  if(!v.ok)return false;
  const myHandle=(B().getSocialProfileCache()?.handle||storedSocialHandle()||'').toLowerCase();
  if(myHandle&&v.handle===myHandle){
    showToast(FiezelI18n.t('social3.scan-self')||'Ini adalah ID profil kamu sendiri.');
    return false;
  }
  setTimeout(()=>socialFriendLinkSheet(v.handle),220);
  return true;
}
window.friendLinkBoot=friendLinkBoot;
function socialFriendLinkSheet(handle){
  try{if(B().getModalOpen())return false}catch(_){}
  openModal(`<div class="modal-mark">${FiezelI18n.t('social3.link-mark')}</div><h2>${FiezelI18n.t('social3.link-title',{handle:esc(handle)})}</h2><p>${FiezelI18n.t('social3.link-body',{handle:esc(handle)})}</p><div class="modal-actions"><button onclick="closeModal()">${FiezelI18n.t('social3.link-cancel')}</button><button class="primary" id="socialFriendLinkBtn" onclick="socialFriendFromLink('${esc(handle)}')" data-testid="friend-link-send"><i data-lucide="user-plus"></i> ${FiezelI18n.t('social3.link-send')}</button></div>`);
  try{socialMicroMoment('friend')}catch(_){}
  return true;
}
window.socialFriendLinkSheet=socialFriendLinkSheet;
function socialFriendAskHandleThenAdd(targetHandle){
  const h=String(targetHandle||'').replace(/^@/,'').toLowerCase();
  openModal(`<div class="modal-mark">${FiezelI18n.t('social3.link-mark')}</div>
    <h2>${FiezelI18n.t('social.deeplink-title')}</h2>
    <p>${FiezelI18n.t('social.deeplink-need-handle')}</p>
    <label class="endpoint-label">${FiezelI18n.t('social.handle-label')}<input id="socialFriendHandleInput" type="text" maxlength="20" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="mis. belajar_terus"></label>
    <p class="social-handle-status muted" id="socialFriendHandleStatus">${FiezelI18n.t('social.handle-rules')}</p>
    <div class="modal-actions">
      <button type="button" onclick="closeModal()">${FiezelI18n.t('social3.link-cancel')}</button>
      <button type="button" class="primary" id="socialFriendCreateBtn" onclick="socialFriendCreateThenAdd('${esc(h)}')"><i data-lucide="user-plus"></i> ${FiezelI18n.t('social.deeplink-create-accept')}</button>
    </div>`);
  try{enhanceUI()}catch(_){}
  setTimeout(()=>{try{$('socialFriendHandleInput')?.focus()}catch(_){}},60);
  return false;
}
window.socialFriendAskHandleThenAdd=socialFriendAskHandleThenAdd;

async function socialFriendCreateThenAdd(targetHandle){
  const core=socialCore();if(!core)return false;
  const h=String(targetHandle||'').replace(/^@/,'').toLowerCase();if(!h)return false;
  const val=$('socialFriendHandleInput')?.value;
  const v=core.validateHandle(val);
  const status=$('socialFriendHandleStatus');
  if(!v.ok){if(status)status.textContent=v.reason;return false}
  const btn=$('socialFriendCreateBtn');
  if(btn){btn.disabled=true;btn.textContent=FiezelI18n.t('social.deeplink-working')}
  try{
    const res=await core.api.profileCreate({handle:v.handle,friendsVisible:true,leagueOptIn:false});
    if(!res.ok&&res.error!=='profile_exists'){
      if(status)status.textContent=res.message;
      if(btn){btn.disabled=false;btn.innerHTML=`<i data-lucide="user-plus"></i> ${FiezelI18n.t('social.deeplink-create-accept')}`;try{enhanceUI()}catch(_){}}
      return false;
    }
    B().setSocialProfileCache(res.data?.profile||null);socialSummaryAt=0;
    try{queueSocialEvidence()}catch(_){}
    return await socialFriendFromLink(h);
  }finally{
    if(btn)btn.disabled=false;
  }
}
window.socialFriendCreateThenAdd=socialFriendCreateThenAdd;

async function socialFriendFromLink(handle){
  const core=socialCore();if(!core)return false;
  const h=String(handle||'').replace(/^@/,'').toLowerCase();if(!h)return false;
  const myHandle=(B().getSocialProfileCache()?.handle||storedSocialHandle()||'').toLowerCase();
  if(myHandle&&h===myHandle){
    showToast(FiezelI18n.t('social3.scan-self')||'Tidak bisa menambahkan akun sendiri sebagai teman.');
    closeModal();
    return false;
  }
  const btn=$('socialFriendLinkBtn');if(btn)btn.disabled=true;
  try{await core.ensureAnon()}catch(_){}
  try{
    const me=await core.api.profileMe();
    if(me&&me.error==='profile_required'){
      if(btn)btn.disabled=false;
      return socialFriendAskHandleThenAdd(h);
    }
    if(me&&me.ok&&me.data?.profile){
      B().setSocialProfileCache(me.data.profile);
      if(B().getSocialProfileCache().handle&&B().getSocialProfileCache().handle.toLowerCase()===h){
        showToast(FiezelI18n.t('social3.scan-self')||'Tidak bisa menambahkan akun sendiri sebagai teman.');
        if(btn)btn.disabled=false;
        closeModal();
        return false;
      }
    }
  }catch(_){}
  const res=await core.api.friendAdd(h);
  if(res.error==='profile_required'){
    if(btn)btn.disabled=false;
    return socialFriendAskHandleThenAdd(h);
  }
  if(res.ok){
    const fh=res.data?.friend?.handle||h;
    showToast(FiezelI18n.t(res.data?.status==='friends'?'social3.link-friends':'social3.link-sent',{handle:fh}),'success');
    socialSummaryAt=0;
    try{socialNotifyResync()}catch(_){}
    try{broadcastSocialSync('friend_added',{handle:fh})}catch(_){}
    closeModal();
    try{socialMicroMoment('friend')}catch(_){}
    if(B().getState().view==='online')renderOnlineTab();else render();
    return true;
  }
  if(btn)btn.disabled=false;
  showToast(res.error==='code_invalid'||res.status===400?FiezelI18n.t('social2.add-invalid'):FiezelI18n.t('social3.link-fail'));
  return false;
}
window.socialFriendFromLink=socialFriendFromLink;
/* ---------------------------------------------------------------- ajak main suara (SLOT 13) */
async function socialAjakVoice(handle){
  const h=String(handle||'').replace(/^@/,'').toLowerCase();if(!h)return false;
  const rtc=(()=>{try{return self.FiezelWebRtcStage||null}catch(_){return null}})();
  if(!rtc||typeof window.openLiveVoiceStage!=='function'){showToast(FiezelI18n.t('social3.voice-off'));return false}
  let flag='off';try{flag=await rtc.probeFlag()}catch(_){flag='off'}
  if(flag!=='on'){showToast(FiezelI18n.t('social3.voice-off'));return false}
  const ok=await window.openLiveVoiceStage().catch(()=>false);
  if(!ok){showToast(FiezelI18n.t('social3.voice-ajak-fail'));return false}
  let shared=false;
  try{if(typeof window.fzStageInviteTo==='function')shared=window.fzStageInviteTo(h)===true}catch(_){shared=false}
  showToast(FiezelI18n.t('social3.voice-ajak-ok',{handle:h}),'success');
  return shared;
}
window.socialAjakVoice=socialAjakVoice;
/* ---------------------------------------------------------------- lencana tab Teman */
function updateTemanBadge(){
  try{
    const n=Number(B().getSocialRequestCount())||0;
    const b=$('fz3TemanBadge');
    if(b){
      b.textContent=n>9?'9+':String(n);
      b.classList.toggle('hidden',n<=0);
    }
    const tb=$('topProfileFriendBadge');
    if(tb){
      tb.textContent=n>9?'9+':String(n);
      tb.classList.toggle('hidden',n<=0);
    }
    refreshNotifBadge();
  }catch(_){}
}
window.updateTemanBadge=updateTemanBadge;
function openJoinClassModal(){
  const cur=learnerClassCode();
  openModal(`<div class="modal-mark">${FiezelI18n.t('nav.school')}</div><h2>${FiezelI18n.t('social2.class-title')}</h2><p class="muted">${FiezelI18n.t('social2.class-desc')}</p>
    ${cur?`<p class="fz2-myid" data-testid="current-class-code">${esc(FiezelI18n.t('social2.class-current',{code:cur}))}</p>`:''}
    <label class="endpoint-label">${FiezelI18n.t('social2.class-label')}<input id="classJoinInput" type="text" maxlength="12" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="mis. 7A-2026" value="${esc(cur)}" data-testid="join-class-input"></label>
    <div class="modal-actions">${cur?`<button class="danger" onclick="leaveClassCode()" data-testid="leave-class-btn">${FiezelI18n.t('social2.class-leave')}</button>`:`<button onclick="closeModal()">${FiezelI18n.t('coach.close-aria')}</button>`}<button class="primary" onclick="joinClassWithCode()" data-testid="join-class-submit"><i data-lucide="school"></i> ${FiezelI18n.t('social2.class-btn')}</button></div>`);
  setTimeout(()=>{try{$('classJoinInput')?.focus()}catch(_){}},60);
}
window.openJoinClassModal=openJoinClassModal;
function saveClassCode(code){try{const ob=JSON.parse(localStorage.getItem('fiezel-onboarding-v1')||'{}');ob.classCode=code;localStorage.setItem('fiezel-onboarding-v1',JSON.stringify(ob))}catch(_){}}
function joinClassWithCode(){
  const raw=String($('classJoinInput')?.value||'').trim().toUpperCase();
  if(!raw)return showToast(FiezelI18n.t('social2.class-empty'));
  if(!/^[A-Z0-9][A-Z0-9-]{2,11}$/.test(raw))return showToast(FiezelI18n.t('social2.class-invalid'),'warn');
  saveClassCode(raw);
  showToast(FiezelI18n.t('social2.class-ok',{code:raw}),'success');
  try{self.FiezelLearnerFlow?.pushToClass?.()}catch(_){}
  closeModal();render();
}
window.joinClassWithCode=joinClassWithCode;
function leaveClassCode(){saveClassCode('');showToast(FiezelI18n.t('social2.class-left'));closeModal();render()}
window.leaveClassCode=leaveClassCode;
/** Ketukan pada kartu undangan = membuka lembar yang sama, bukan melempar ke layar lain. */
function socialHomeOpenInvite(){
  const link=inviteLink();const entry=link?link.pending():null;
  if(!entry)return socialHomeOpenOnline();
  openSocialInviteSheet(entry);
  return true;
}
window.socialHomeOpenInvite=socialHomeOpenInvite;
/** Membuka Online menandai kabar sudah terbaca — lencana tidak boleh menetap selamanya. */
function socialHomeOpenOnline(){
  try{socialNotifyCore()?.markAllRead()}catch(_){}
  go('online');
  return true;
}
window.socialHomeOpenOnline=socialHomeOpenOnline;
/* ---------------------------------------------------------------- JEMBATAN UNDANGAN (deep link) */
/* AKAR MASALAH yang ditutup blok ini — empat lapis, semuanya nyata sebelum rilis ini:
 *
 *   1. Undangan dikirim sebagai KALIMAT berisi tautan. `?invite=KODE` hanya MENGISI kolom
 *      teks di Online → tab Teman; ia tidak menukarkan apa pun. Murid yang mengetuk tautan
 *      harus menemukan sendiri layar itu — tiga ketukan buta sesudah tautannya terbuka.
 *   2. Tautan mendarat di PERAMBAN, bukan PWA terpasang. Itu batas platform (lihat catatan
 *      panjang di features/social/fiezel-invite-link.js), jadi jawabannya BUKAN memaksa
 *      tautan membuka PWA — melainkan menyimpan kodenya di origin yang sama supaya PWA
 *      MENEMUKANNYA sendiri, dan menyediakan share_target sebagai jalan masuk yang benar.
 *   3. NOL notifikasi di kedua sisi. Pengundang tidak pernah tahu undangannya diterima.
 *   4. Sesudah berteman pun tidak ada apa-apa untuk dimasuki bersama.
 *
 * Lembar di bawah ini menjawab (1) dan (4); socialNotifyPoll() menjawab (3); modul jembatan
 * + manifest menjawab sebanyak yang bisa dijawab dari (2).
 */
let socialInviteSheetOpen=false,socialInviteBusy=false,socialInviteBooted=false;
function inviteLink(){try{return self.FiezelInviteLink||null}catch(_){return null}}
function socialNotifyCore(){try{return self.FiezelSocialNotify||null}catch(_){return null}}

/* ---------------------------------------------------------------- ajakan pasang ke Home Screen */
/* Tautan undangan yang dibuka dari WhatsApp SELALU mendarat di tab peramban, bukan aplikasi
 * terpasang (batas platform, lihat catatan panjang di fiezel-invite-link.js). Sesudah undangan
 * DITERIMA di tab itu — momen paling wajar untuk mengajak murid memasang aplikasinya, supaya
 * besok cukup ketuk icon. Chrome/Android punya `beforeinstallprompt` yang bisa dipicu dari
 * kode; Safari/iOS TIDAK PUNYA API itu sama sekali, jadi satu-satunya jalan di sana adalah
 * instruksi manual (Bagikan → Tambah ke Layar Utama). Dua platform, dua markup, nol janji
 * yang tidak bisa ditepati salah satunya. */
let deferredInstallPrompt=null;
try{
  self.addEventListener?.('beforeinstallprompt',e=>{
    e.preventDefault();               // tahan banner bawaan Chrome — kita tawarkan di momen kita sendiri
    deferredInstallPrompt=e;
  });
  self.addEventListener?.('appinstalled',()=>{deferredInstallPrompt=null});
}catch(_){}
function isStandaloneApp(){try{return self.FiezelBackNav?.standalone?.(self)===true}catch(_){return false}}
function isIosPlatform(){try{return /iP(hone|ad|od)/.test(navigator.userAgent||'')}catch(_){return false}}
/** Nudge hanya relevan di tab peramban biasa: aplikasi terpasang tidak perlu mengajak dirinya sendiri. */
function socialShouldOfferInstall(){return !isStandaloneApp()&&(!!deferredInstallPrompt||isIosPlatform())}
function socialInstallNudgeMarkup(){
  if(!socialShouldOfferInstall())return '';
  if(deferredInstallPrompt){
    return `<div class="social-install-nudge"><p class="muted">${FiezelI18n.t('social.install-body')}</p><div class="modal-actions"><button onclick="socialPromptInstall()"><i data-lucide="download"></i> ${FiezelI18n.t('social.install-btn')}</button></div></div>`;
  }
  if(isIosPlatform())return `<div class="social-install-nudge"><p class="muted">${FiezelI18n.t('social.install-ios-body')}</p></div>`;
  return '';
}
async function socialPromptInstall(){
  if(!deferredInstallPrompt)return false;
  const evt=deferredInstallPrompt;deferredInstallPrompt=null;
  try{
    evt.prompt();
    const choice=await evt.userChoice;
    if(choice?.outcome==='accepted')showToast(FiezelI18n.t('social.install-done-toast'),'success');
  }catch(_){/* dialog sistem dibatalkan/gagal — tidak fatal, murid masih di tab yang jalan */}
  // Nudge sudah tidak relevan lagi (diterima atau ditolak) — cat ulang supaya tombolnya hilang.
  try{const host=document.querySelector('.social-install-nudge');if(host)host.remove()}catch(_){}
  return true;
}
window.socialPromptInstall=socialPromptInstall;

/**
 * Satu-satunya pintu masuk undangan. Dipanggil SESUDAH alur sambutan selesai supaya lembar
 * ini tidak pernah bertumpuk di atas perkenalan/izin notifikasi, dan lagi setiap kali tab
 * kembali terlihat (share sheet Android mendaratkan alamat baru di dokumen yang sama).
 */
function socialInviteBoot(){
  const link=inviteLink();if(!link)return null;
  let entry=null;
  try{entry=link.capture({})}catch(_){entry=null}
  if(!socialInviteBooted){
    socialInviteBooted=true;
    try{
      document.addEventListener?.('visibilitychange',()=>{
        if(document.visibilityState!=='visible')return;
        try{link.capture({})}catch(_){}
        maybeOpenSocialInviteSheet();
        socialNotifyPoll();
        try{inboxPoll(false)}catch(_){}
      });
      // launch_handler:focus-existing memakai ulang jendela PWA yang sudah terbuka; alamat
      // barunya sampai lewat navigasi, jadi popstate adalah tanda "ada alamat baru" juga.
      window.addEventListener?.('popstate',()=>{try{link.capture({})}catch(_){}maybeOpenSocialInviteSheet()});
    }catch(_){}
  }
  maybeOpenSocialInviteSheet();
  return entry;
}
/**
 * Buka lembar HANYA kalau: ada undangan tertunda, layar sedang tidak dipakai hal lain, dan
 * jalur online memang HIDUP. Fail-closed sama seperti seluruh lane ini — memunculkan lembar
 * undangan yang ujungnya "fitur belum aktif" adalah pintu buntu yang dibuka sendiri.
 * Kodenya tidak hilang: ia tetap tertunda dan lembar ini lahir sendiri begitu flag hidup.
 */
function maybeOpenSocialInviteSheet(){
  try{
    const link=inviteLink(),core=socialCore();
    if(!link||!core)return false;
    const entry=link.pending();if(!entry||entry.kind!==link.KIND_FRIEND)return false;
    // Lembar bisa ditutup lewat jalan yang tidak melewati socialInviteLater(): tombol Kembali
    // perangkat, latar modal, atau Esc. Tanpa baris ini penanda tetap 'terbuka' seumur sesi
    // dan undangannya tidak akan pernah muncul lagi sampai aplikasi dimuat ulang.
    if(socialInviteSheetOpen&&!B().getModalOpen())socialInviteSheetOpen=false;
    if(socialInviteSheetOpen||B().getModalOpen())return false;
    const flag=core.socialFlag();
    if(flag==='off'||flag==='offline')return false;
    // 'unknown' = /api/config belum pernah dijawab. Bertanya sekali, lalu coba lagi — bukan
    // membuka lembar di atas ketidaktahuan.
    if(flag!=='on'){core.probeFlag().then(f=>{if(f==='on')maybeOpenSocialInviteSheet()}).catch(()=>{});return false}
    openSocialInviteSheet(entry);
    return true;
  }catch(_){return false}
}
function socialInviteSheetShell(inner){
  return `<div class="modal-mark">${FiezelI18n.t('social.deeplink-mark')}</div><div id="socialInviteSheet">${inner}</div>`;
}
function socialInvitePaint(inner){
  const host=$('socialInviteSheet');
  if(host){host.innerHTML=inner;enhanceUI();return true}
  openModal(socialInviteSheetShell(inner));socialInviteSheetOpen=true;return true;
}
function openSocialInviteSheet(entry){
  socialInviteSheetOpen=true;
  const code=String(entry?.code||'');
  openModal(socialInviteSheetShell(
    `<h2>${FiezelI18n.t('social.deeplink-title')}</h2>
     <p>${FiezelI18n.t('social.deeplink-body')}</p>
     <div class="social-code">${esc(code)}</div>
     <div class="modal-actions"><button onclick="socialInviteLater()">${FiezelI18n.t('social.deeplink-later')}</button><button class="primary" id="socialInviteAcceptBtn" onclick="socialInviteAccept()"><i data-lucide="handshake"></i> ${FiezelI18n.t('social.deeplink-accept')}</button></div>`
  ));
  try{socialMicroMoment('friend')}catch(_){}
}
/** "Nanti saja" TIDAK membuang kodenya: ia tetap tertunda dan bisa dibuka lagi dari Home. */
function socialInviteLater(){
  socialInviteSheetOpen=false;closeModal();
  showToast(FiezelI18n.t('social.deeplink-saved-toast'),'success');
  try{render()}catch(_){}
  return true;
}
window.socialInviteLater=socialInviteLater;
/**
 * Terima undangan. Seluruh rantai — sesi anon, profil, tukar kode — dikerjakan DI DALAM
 * lembar ini. Murid tidak pernah dilempar ke layar lain untuk menyelesaikan satu undangan.
 */
async function socialInviteAccept(){
  if(socialInviteBusy)return false;
  const link=inviteLink(),core=socialCore();
  if(!link||!core)return false;
  const entry=link.pending();if(!entry)return socialInviteLater();
  socialInviteBusy=true;
  const btn=$('socialInviteAcceptBtn');if(btn){btn.disabled=true;btn.textContent=FiezelI18n.t('social.deeplink-working')}
  try{
    if(typeof navigator!=='undefined'&&navigator.onLine===false){socialInvitePaint(socialInviteNoticeMarkup(FiezelI18n.t('social.deeplink-offline')));return false}
    let flag='off';try{flag=await core.probeFlag()}catch(_){flag='off'}
    if(flag!=='on'){socialInvitePaint(socialInviteNoticeMarkup(FiezelI18n.t('social.deeplink-flag-off')));return false}
    try{await core.ensureAnon()}catch(_){}
    const me=await core.api.profileMe();
    if(me.error==='profile_required')return socialInviteAskHandle();
    if(!me.ok&&me.error!=='profile_required'){socialInvitePaint(socialInviteNoticeMarkup(me.message));return false}
    B().setSocialProfileCache(me.data?.profile||B().getSocialProfileCache());
    return await socialInviteRedeem(entry.code);
  }finally{socialInviteBusy=false}
}
window.socialInviteAccept=socialInviteAccept;
function socialInviteNoticeMarkup(message){
  return `<h2>${FiezelI18n.t('social.deeplink-title')}</h2><p>${esc(String(message||''))}</p>
    <div class="modal-actions"><button class="primary" onclick="socialInviteLater()">${FiezelI18n.t('social.deeplink-later')}</button></div>`;
}
/** Belum punya profil: kolom nama samaran muncul DI LEMBAR YANG SAMA, bukan di layar lain. */
function socialInviteAskHandle(){
  socialInvitePaint(`<h2>${FiezelI18n.t('social.deeplink-title')}</h2>
    <p>${FiezelI18n.t('social.deeplink-need-handle')}</p>
    <label class="endpoint-label">${FiezelI18n.t('social.handle-label')}<input id="socialInviteHandle" type="text" maxlength="20" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="mis. belajar_terus"></label>
    <p class="social-handle-status muted" id="socialInviteHandleStatus">${FiezelI18n.t('social.handle-rules')}</p>
    <div class="modal-actions"><button onclick="socialInviteLater()">${FiezelI18n.t('social.deeplink-later')}</button><button class="primary" id="socialInviteAcceptBtn" onclick="socialInviteCreateThenAccept()"><i data-lucide="user-plus"></i> ${FiezelI18n.t('social.deeplink-create-accept')}</button></div>`);
  return false;
}
async function socialInviteCreateThenAccept(){
  if(socialInviteBusy)return false;
  const link=inviteLink(),core=socialCore();if(!link||!core)return false;
  const entry=link.pending();if(!entry)return socialInviteLater();
  const v=core.validateHandle($('socialInviteHandle')?.value);
  const status=$('socialInviteHandleStatus');
  if(!v.ok){if(status)status.textContent=v.reason;return false}
  socialInviteBusy=true;
  const btn=$('socialInviteAcceptBtn');if(btn){btn.disabled=true;btn.textContent=FiezelI18n.t('social.deeplink-working')}
  try{
    // Kesepakatan privasi bawaan lembar undangan = yang paling tertutup yang tetap membuat
    // fitur teman bermakna: progres terlihat oleh TEMAN, liga TIDAK diikuti. Keduanya bisa
    // diubah kapan pun di Pengaturan; menyalakan liga diam-diam bukan hak lembar ini.
    const res=await core.api.profileCreate({handle:v.handle,friendsVisible:true,leagueOptIn:false});
    if(!res.ok&&res.error!=='profile_exists'){
      if(status)status.textContent=res.message;
      if(btn){btn.disabled=false;btn.innerHTML=`<i data-lucide="user-plus"></i> ${FiezelI18n.t('social.deeplink-create-accept')}`;enhanceUI()}
      return false;
    }
    B().setSocialProfileCache(res.data?.profile||null);socialSummaryAt=0;
    try{queueSocialEvidence()}catch(_){}
    return await socialInviteRedeem(entry.code);
  }finally{socialInviteBusy=false}
}
window.socialInviteCreateThenAccept=socialInviteCreateThenAccept;
async function socialInviteRedeem(code){
  const link=inviteLink(),core=socialCore();if(!link||!core)return false;
  const res=await core.api.redeem(code);
  if(res.ok&&res.data?.friend){
    const handle=String(res.data.friend.handle||'');
    // Kode selesai: ditandai supaya lembar ini tidak lahir lagi di boot berikutnya.
    try{link.markHandled(code)}catch(_){}
    socialSummaryAt=0;
    // Potret disegarkan DIAM-DIAM: teman yang baru saja KITA tambahkan sendiri bukan kabar,
    // dan membiarkannya masuk selisih akan melahirkan notifikasi "undanganmu diterima" palsu.
    socialNotifyResync();
    socialInvitePaint(`<h2>${FiezelI18n.t('social.deeplink-success-title')}</h2>
      <p>${FiezelI18n.t('social.deeplink-success-body',{handle:esc(handle)})}</p>
      <div class="modal-actions"><button onclick="socialInviteOpenFriends()"><i data-lucide="users"></i> ${FiezelI18n.t('social.deeplink-open-btn')}</button><button class="primary" onclick="socialInviteOpenDuel()"><i data-lucide="swords"></i> ${FiezelI18n.t('social.deeplink-duel-btn')}</button></div>
      ${socialInstallNudgeMarkup()}`);
    socialMicroMoment('friend');
    return true;
  }
  // code_invalid = kadaluwarsa / sudah dipakai / kode sendiri. Server sengaja tidak
  // membedakannya (anti-oracle), jadi klien pun tidak boleh menebak — tetapi kode itu
  // TIDAK akan pernah berhasil, jadi menahannya di antrean hanya melahirkan lembar berulang.
  if(res.error==='code_invalid'||res.error==='schema_invalid'){try{link.markHandled(code)}catch(_){}}
  socialInvitePaint(socialInviteNoticeMarkup(res.message));
  return false;
}
function socialInviteOpenFriends(){socialInviteSheetOpen=false;closeModal();onlineTab='teman';go('online');return true}
window.socialInviteOpenFriends=socialInviteOpenFriends;
/** Langsung masuk permainan — inilah "teman langsung bisa main" yang selama ini hilang. */
function socialInviteOpenDuel(){
  socialInviteSheetOpen=false;closeModal();go('learn');
  setTimeout(()=>{try{const M=self.FiezelLearnerFlow,st=M?._state?.();if(st&&M?.render){st.tab='duel';M.render()}}catch(_){}},140);
  return true;
}
window.socialInviteOpenDuel=socialInviteOpenDuel;
function openDuelModal(){
  openModal(`<div class="modal-mark">DUEL BELAJAR</div>
    <h2>${esc(FiezelI18n.t('student.duel-invite-title'))}</h2>
    <p class="muted">${esc(FiezelI18n.t('social.deeplink-desc')||FiezelI18n.t('student.flow-sub-ready'))}</p>
    <div class="modal-actions">
      <button onclick="closeModal()">${FiezelI18n.t('coach.close-aria')}</button>
      <button class="primary" onclick="socialInviteOpenDuel()"><i data-lucide="swords"></i> ${FiezelI18n.t('social.deeplink-duel-btn')}</button>
    </div>`);
  try{enhanceUI()}catch(_){}
}
window.openDuelModal=openDuelModal;
/* ---------------------------------------------------------------- kabar dari teman (notifikasi) */
let socialNotifyAt=0,socialNotifyBusy=false;
const SOCIAL_NOTIFY_MIN_GAP_MS=90000;   // satu tanya per satu setengah menit, bukan per render
/**
 * Bandingkan daftar teman hari ini dengan potret terakhir. Teman baru = undanganmu DITERIMA.
 * Sorakan bertambah = temanmu menyoraki belajarmu. Dua kabar yang sebelumnya HILANG total.
 *
 * Batas jujur jalur ini: ia berjalan saat aplikasi dibuka atau kembali terlihat, BUKAN saat
 * layar terkunci — push server belum ada (lihat features/social/fiezel-social-notify.js).
 * Karena itu tidak ada satu pun naskah di bawah yang menjanjikan notifikasi seketika.
 */
async function socialNotifyPoll(force){
  const core=socialCore(),notify=socialNotifyCore();
  if(!core||!notify)return null;
  if(socialNotifyBusy)return null;
  if(!force&&Date.now()-socialNotifyAt<SOCIAL_NOTIFY_MIN_GAP_MS)return null;
  if(typeof navigator!=='undefined'&&navigator.onLine===false)return null;
  socialNotifyBusy=true;
  if(!force)socialNotifyAt=Date.now();
  try{
    let flag='off';try{flag=await core.probeFlag()}catch(_){flag='off'}
    if(flag!=='on'){socialNotifyAt=Date.now();return null}
    const fr=await core.api.friends();
    if(!fr.ok||!fr.data){socialNotifyAt=Date.now();return null}
    socialNotifyAt=Date.now();
    /* Permintaan masuk ditarik BERSAMA daftar teman, di ronde yang sama. Ia bukan teman,
       jadi ia tidak pernah muncul di fr.data - tanpa panggilan ini tidak ada tempat mana pun
       yang bisa melahirkan kabar "ada yang ingin berteman denganmu". */
    let reqHandles=null;
    try{const rq=await core.api.friendRequests();
      if(rq.ok&&Array.isArray(rq.data?.requests)){
        notifCachedRequests=rq.data.requests;
        reqHandles=rq.data.requests.map(x=>String(x&&x.handle||''));
        B().setSocialRequestCount(reqHandles.length);
        try{updateTemanBadge();refreshNotifBadge()}catch(_){}
      }}catch(_){}
    const next=notify.snapshotOf(fr.data,undefined,reqHandles);
    const prev=notify.readSnapshot();
    const events=notify.diff(prev,next);
    notify.writeSnapshot(next);
    if(!events.length)return [];
    const added=notify.push(events);
    socialNotifyAnnounce(notify.notifiable(added));
    try{if(B().getState().view==='home'&&!isInputActive())render()}catch(_){}
    return added;
  }catch(_){return null}
  finally{socialNotifyBusy=false}
}
let socialSyncChannel=null;
try{
  if(typeof BroadcastChannel!=='undefined'){
    socialSyncChannel=new BroadcastChannel('fiezel-social-sync');
    socialSyncChannel.onmessage=(ev)=>{
      try{
        if(!ev||!ev.data)return;
        socialSummaryAt=0;
        try{refreshFriendRequestCount(true)}catch(_){}
        try{socialNotifyPoll(true)}catch(_){}
        if(B().getState().view==='online'&&onlineTab==='teman')renderOnlineTab();
        else if(B().getState().view==='home')refreshSocialSummaryCard();
      }catch(_){}
    };
  }
}catch(_){}
function broadcastSocialSync(type,payload){
  try{socialSyncChannel?.postMessage?.({type:type,payload:payload,at:Date.now()})}catch(_){}
  try{localStorage.setItem('fiezel-social-sync-v1',String(Date.now()))}catch(_){}
}
window.broadcastSocialSync=broadcastSocialSync;

/** Potret ulang tanpa melahirkan kabar — dipakai sesudah kita sendiri yang menambah teman. */
function socialNotifyResync(){
  _socialTemanCacheAt=0;_socialBoardFriendsAt=0;
  const core=socialCore(),notify=socialNotifyCore();
  if(!core||!notify)return false;
  (async()=>{try{
    const fr=await core.api.friends();
    if(!fr.ok||!fr.data)return;
    /* Permintaan ikut dipotret di sini juga. Kalau tidak, resync menulis potret tanpa medan
       `requests`, dan ronde berikutnya memperlakukannya sebagai garis dasar baru - setiap
       permintaan yang sedang menggantung kehilangan kabarnya diam-diam. */
    let rh=null;
    try{const rq=await core.api.friendRequests();if(rq.ok&&Array.isArray(rq.data?.requests))rh=rq.data.requests.map(x=>String(x&&x.handle||''))}catch(_){}
    notify.writeSnapshot(notify.snapshotOf(fr.data,undefined,rh));
    try{broadcastSocialSync('resync')}catch(_){}
  }catch(_){}})();
  return true;
}
/**
 * Angkat kabar ke permukaan. Aplikasi TERLIHAT → toast (notifikasi sistem di atas aplikasi
 * yang sedang dipandang adalah gangguan, bukan kabar). Aplikasi di latar → notifikasi sistem
 * lewat service worker, memakai izin yang SUDAH diberikan murid; tidak pernah meminta izin
 * baru dari sini.
 */
function socialNotifyAnnounce(events){
  const list=Array.isArray(events)?events:[];
  if(!list.length)return false;
  const visible=(()=>{try{return document.visibilityState==='visible'}catch(_){return true}})();
  for(const e of list){
    const text=socialNotifyText(e);
    if(!text)continue;
    if(visible){showToast(text);try{socialMicroMoment(e.kind==='cheer_received'?'cheer':'friend')}catch(_){}}
    else socialNotifySystem(text,e);
  }
  return true;
}
function socialNotifyText(e){
  if(!e)return '';
  if(e.kind==='friend_request')return FiezelI18n.t('social.notify-friend-request',{handle:String(e.handle||'')});
  if(e.kind==='friend_accepted')return FiezelI18n.t('social.notify-friend-accepted',{handle:String(e.handle||'')});
  if(e.kind==='cheer_received')return FiezelI18n.t('social.notify-cheer',{handle:String(e.handle||''),count:Math.max(1,Number(e.count)||1)});
  if(e.kind==='friend_milestone')return FiezelI18n.t('social.notify-milestone',{handle:String(e.handle||'')});
  return '';
}
async function socialNotifySystem(body,event){
  try{
    if(notificationPermission()!=='granted')return false;
    if(!navigator?.serviceWorker?.ready)return false;
    const reg=await navigator.serviceWorker.ready;
    // tag per-jenis: sepuluh sorakan menjadi SATU baris yang diperbarui, bukan sepuluh baris.
    await reg.showNotification(FiezelI18n.t('social.notify-title'),{
      body:String(body||'').slice(0,180),
      tag:`fiezel-social-${String(event?.kind||'news')}`,
      renotify:false,icon:'./apple-touch-icon.png',badge:'./favicon-64.png',
      data:{url:'./'}
    });
    return true;
  }catch(_){return false}
}
/**
 * Lembar undangan TIDAK BOLEH bertumpuk di atas perkenalan, permintaan nama, atau tawaran
 * notifikasi — tiga panel yang memang mengantre di boot pertama. Alur itu tidak memancarkan
 * satu peristiwa "selesai" yang bisa didengar dari sini (tiap cabangnya `return null` sendiri),
 * jadi yang dipakai adalah syarat yang benar-benar bisa dibaca: tidak ada modal terbuka.
 * Sepuluh percobaan × 1,6 detik ≈ 16 detik — cukup untuk perkenalan terpanjang, dan sesudah
 * itu diam. Undangannya tidak hilang: lencana Home tetap ada, dan lembar ini lahir lagi
 * saat tab kembali terlihat.
 */
function armSocialInviteSheet(tries){
  let left=Number.isFinite(tries)?tries:10;
  const tick=()=>{
    if(maybeOpenSocialInviteSheet())return;
    if(--left<=0)return;
    const t=setTimeout(tick,1600);t?.unref?.();
  };
  const first=setTimeout(tick,1600);first?.unref?.();
  // Kabar dari teman ditanyakan sekali sesudah boot tenang — sesudah konten dan suara
  // selesai berebut pita, bukan di tengahnya.
  const poll=setTimeout(()=>{socialNotifyPoll(true);try{startNotifPolling()}catch(_){}},1500);poll?.unref?.();
  return true;
}
/** Jumlah kabar belum terbaca — dipakai lencana kartu Home. */
function socialUnreadCount(){try{return socialNotifyCore()?.unreadCount()||0}catch(_){return 0}}
function socialPendingInvite(){try{return inviteLink()?.pending()||null}catch(_){return null}}
window.socialNotifyPoll=socialNotifyPoll;
/* ---------------------------------------------------------------- LONCENG NOTIFIKASI (topbar) */
/* Satu lonceng, semua kabar: tugas dari guru (features/notify/fiezel-inbox.js, polling
 * /api/learner/class-assignments), teman baru / sorakan / milestone (fiezel-social-notify.js),
 * dan undangan teman yang menunggu. Ketuk tugas = sesinya langsung terbuka di Belajar hari ini;
 * hasilnya kembali ke guru lewat jalur class-report yang sudah ada. */
function inboxCore(){try{return self.FiezelInbox||null}catch(_){return null}}
function notifUnreadTotal(){
  let n=0;
  try{n+=inboxCore()?.unread()||0}catch(_){}
  try{
    const box=socialNotifyCore()?.inbox()||[];
    n+=box.filter(e=>!e.read&&e.kind!=='friend_request').length;
  }catch(_){n+=socialUnreadCount()}
  n+=Math.max(0,Number(B().getSocialRequestCount())||0);
  if(socialPendingInvite())n+=1;
  n+=Math.max(0,Number(B().getOwnerMessagesUnreadCount())||0);
  try{n+=universalRankUnreadCount()}catch(_){}
  return n;
}
let lastGlobalInputAt=0;
try{
  if(typeof document!=='undefined'){
    document.addEventListener?.('input',()=>{lastGlobalInputAt=Date.now()},{passive:true,capture:true});
    document.addEventListener?.('keydown',()=>{lastGlobalInputAt=Date.now()},{passive:true,capture:true});
  }
}catch(_){}
function isInputActive(){
  try{
    if(typeof B().getModalOpen()!=='undefined'&&B().getModalOpen())return true;
    const a=document.activeElement;
    if(!a||a===document.body)return false;
    const isField=/^(INPUT|TEXTAREA|SELECT)$/i.test(a.tagName||'')||Boolean(a.isContentEditable);
    if(isField&&Date.now()-lastGlobalInputAt<2000)return true;
    return isField;
  }catch(_){return false}
}
function refreshNotifBadge(){
  try{if(B().getState().view==='classroom'&&$('fzClassHub')&&!$('fzClassHub').querySelector('[data-testid="class-runner"]')){if(!isInputActive())self.FiezelClassHub?.renderStudent?.({quiet:true})}}catch(_){}
  const n=notifUnreadTotal();
  try{
    if(typeof navigator!=='undefined'){
      if(n>0)navigator.setAppBadge?.(n)?.catch?.(()=>{});
      else navigator.clearAppBadge?.()?.catch?.(()=>{});
    }
  }catch(_){}
  const b=$('fzNotifBadge');if(!b)return false;
  b.textContent=n>9?'9+':String(n);
  b.classList.toggle('hidden',n<=0);
  $('fzNotifBtn')?.classList.toggle('has-new',n>0);
  return true;
}
function notifTimeLabel(ts){try{const d=new Date(Number(ts)||Date.now()),diff=Date.now()-d.getTime();if(diff<60000)return t('sinkron.baru-saja','baru saja');if(diff<3600000)return t('sinkron.menit-lalu','{n} menit lalu',{n:Math.max(1,Math.round(diff/60000))});if(diff<86400000)return t('sinkron.jam-lalu','{n} jam lalu',{n:Math.max(1,Math.round(diff/3600000))});return d.toLocaleDateString('id-ID',{day:'numeric',month:'short'})}catch(_){return ''}}
function notifItemMarkup(e){
  const time=`<small>${esc(notifTimeLabel(e.at))}</small>`;
  if(e.kind==='teacher_assignment'){
    const meta=[(e.mode==='ujian'?t('notif.ujian-mini-label','Ujian mini'):t('nav.practice','Latihan')),e.count?`${e.count} ${t('guru.soal-count','soal')}`:'',e.minutes?t('guru.n-menit',{n:e.minutes}):'',e.deadline?`${t('guru.tenggat-label','Tenggat')}: ${e.deadline}`:''].filter(Boolean).join(' · ');
    return `<li class="notif-item is-teacher${e.read?'':' is-unread'}" data-testid="notif-item-${esc(e.id)}"><span class="notif-icon"><i data-lucide="${e.mode==='ujian'?'shield-check':'clipboard-list'}" aria-hidden="true"></i></span><div class="notif-body"><b>${esc(inboxCore()?.text(e)||e.title||'')}</b><small>${esc(meta)}</small>${time}</div><button type="button" class="notif-cta" onclick="openAssignmentFromNotif('${esc(e.id)}')" data-testid="notif-open-${esc(e.id)}">${t('notif.open-assignment','Kerjakan sekarang')} <i data-lucide="arrow-right" aria-hidden="true"></i></button></li>`;
  }
  if(e.kind==='scholarship_alert'){
    const meta=e.deadline?`${t('guru.tenggat-label')}: ${e.deadline}`:'';
    let schTitle=String(e.title||'');
    if(e.programTitle||/^beasiswa\.notif\./.test(schTitle)){
      const progObj=(self.FiezelScholarshipRadar?.FALLBACK_PROGRAMS||[]).find(p=>p.id===e.programId);
      const pName=e.programTitle||progObj?.shortTitle||progObj?.title||e.programId||'';
      const isClosing=e.alertStatus==='closing_soon'||/closing/.test(schTitle)||/-closing_soon$/.test(String(e.id||''));
      const remDays=e.daysUntilClose!=null?e.daysUntilClose:(e.deadline?Math.max(1,Math.ceil((Date.parse(e.deadline)-Date.now())/86400000)):7);
      schTitle=isClosing
        ?FiezelI18n.t('beasiswa.notif.closing-title',{days:remDays,title:pName})
        :FiezelI18n.t('beasiswa.notif.open-title',{title:pName});
    }
    return `<li class="notif-item is-scholarship${e.read?'':' is-unread'}" data-testid="notif-item-${esc(e.id)}"><span class="notif-icon"><i data-lucide="graduation-cap" aria-hidden="true"></i></span><div class="notif-body"><b>${esc(schTitle)}</b>${meta?`<small>${esc(meta)}</small>`:''}${time}</div><button type="button" class="notif-cta" onclick="openScholarshipFromNotif('${esc(e.id)}')" data-testid="notif-open-${esc(e.id)}">${esc(FiezelI18n.t('beasiswa.notif.cta'))} <i data-lucide="arrow-right" aria-hidden="true"></i></button></li>`;
  }
  const icon=e.kind==='cheer_received'?'party-popper':e.kind==='friend_milestone'?'trophy':e.kind==='friend_accepted'?'user-check':'user-plus';
  return `<li class="notif-item is-social${e.read?'':' is-unread'}" data-testid="notif-item-social"><span class="notif-icon"><i data-lucide="${icon}" aria-hidden="true"></i></span><div class="notif-body"><b>${esc(socialNotifyText(e))}</b>${time}</div><button type="button" class="notif-cta is-ghost" onclick="closeModal();go('profile')">${t('social.home-open','Buka')}</button></li>`;
}
function openUniversalLeaderboardFromNotif(){
  try{markUniversalRankNotifsRead()}catch(_){}
  closeModal();
  refreshNotifBadge();
  onlineTab='papan';
  onlineBoardTab='universal';
  go('online');
  return true;
}
window.openUniversalLeaderboardFromNotif=openUniversalLeaderboardFromNotif;
function renderNotifListMarkup(teacher,requests,social,invite,scholarships,univNotifs){
  let list='';
  if(Array.isArray(univNotifs)&&univNotifs.length){
    list+=`<li class="notif-section">${esc(FiezelI18n.t('univ.notif-section'))}</li>`+univNotifs.slice(0,5).map(u=>{
      const time=u.at?`<small>${esc(notifTimeLabel(u.at))}</small>`:'';
      return `<li class="notif-item is-univ-rank${u.read?'':' is-unread'}" data-testid="notif-univ-${esc(u.id)}"><span class="notif-icon" style="background:linear-gradient(135deg,#FFE066,#F59E0B);color:#161618;">${fzIcon('trophy',18)}</span><div class="notif-body"><b>${esc(FiezelI18n.t('univ.notif-title',{rank:u.rank}))}</b><small>${esc(FiezelI18n.t('univ.notif-sub',{day:u.day,xp:u.xp,total:u.total}))}</small>${time}</div><button type="button" class="notif-cta" onclick="openUniversalLeaderboardFromNotif()" data-testid="notif-open-univ-${esc(u.id)}">${esc(FiezelI18n.t('univ.notif-cta'))} <i data-lucide="arrow-right" aria-hidden="true"></i></button></li>`;
    }).join('');
  }
  if(invite)list+=`<li class="notif-item is-invite is-unread" data-testid="notif-item-invite"><span class="notif-icon"><i data-lucide="mail-open" aria-hidden="true"></i></span><div class="notif-body"><b>${t('notif.invite-pending','Undangan teman menunggu — ketuk untuk menerima.')}</b></div><button type="button" class="notif-cta" onclick="closeModal();socialHomeOpenInvite()">${t('social.home-open','Buka')}</button></li>`;
  if(scholarships&&scholarships.length)list+=`<li class="notif-section">${esc(FiezelI18n.t('beasiswa.notif.section'))}</li>`+scholarships.map(notifItemMarkup).join('');
  if(requests.length){
    list+=`<li class="notif-section">${t('social3.req-section-title','Permintaan Pertemanan Masuk')}</li>`+requests.map(r=>{
      const h=esc(String(r.handle||''));
      const name=esc(String(r.displayName||r.handle||''));
      const time=r.at?`<small>${esc(notifTimeLabel(r.at))}</small>`:'';
      return `<li class="notif-item is-friend-req is-unread" data-testid="notif-item-req-${h}"><span class="notif-icon" style="background:#0284C7;color:#fff;font-weight:800;font-size:14px;">${h.charAt(0).toUpperCase()}</span><div class="notif-body"><b>${name}</b><small>@${h} · ${t('social2.req-title','Permintaan teman')}</small>${time}</div><div style="grid-column:2;display:flex;gap:8px;margin-top:2px;"><button type="button" class="notif-cta is-ghost" onclick="notifRejectFriend('${h}')" style="padding:6px 12px;font-size:.82rem;" data-testid="notif-reject-${h}">${t('social2.req-reject','Tolak')}</button><button type="button" class="notif-cta" onclick="notifAcceptFriend('${h}')" style="padding:6px 14px;font-size:.82rem;background:#0284C7;color:#fff;" data-testid="notif-accept-${h}">${t('social2.req-accept','Terima')}</button></div></li>`;
    }).join('');
  }
  if(teacher.length)list+=`<li class="notif-section">${t('notif.section-teacher','Dari guru')}</li>`+teacher.map(notifItemMarkup).join('');
  if(social.length){
    const activeHandles=new Set(requests.map(r=>String(r.handle||'').toLowerCase()));
    const filteredSocial=social.filter(e=>!(e.kind==='friend_request'&&activeHandles.has(String(e.handle||'').toLowerCase())));
    if(filteredSocial.length){
      list+=`<li class="notif-section">${t('notif.section-social','Teman')}</li>`+filteredSocial.slice(0,20).map(notifItemMarkup).join('');
    }
  }
  if(B().getCachedOwnerMessages()&&B().getCachedOwnerMessages().length){
    list+=`<li class="notif-section">${t('owner.section-title','Pesan Tim Pengembang')}</li>`+B().getCachedOwnerMessages().slice(0,5).map(m=>{
      const isUnread=!m.is_read&&m.sender==='owner';
      const time=m.created_at?`<small>${esc(notifTimeLabel(m.created_at))}</small>`:'';
      const gemBadge=m.gem_amount>0?` · <span style="color:#b45309;font-weight:700;">+${esc(String(m.gem_amount))} GEM</span>`:'';
      return `<li class="notif-item is-owner-msg${isUnread?' is-unread':''}" data-testid="notif-owner-msg-${esc(m.id)}"><span class="notif-icon" style="background:#2563eb;color:#fff;font-weight:800;font-size:14px;"><i data-lucide="mail-open" aria-hidden="true"></i></span><div class="notif-body"><b>${esc(m.title||t('owner.default-title','Pesan Tim Fiezel'))}</b><small>${m.sender==='owner'?t('owner.dev-team','Tim Pengembang'):t('owner.your-reply','Balasan Kamu')}${gemBadge}</small>${time}</div><button type="button" class="notif-cta" onclick="openOwnerMessageModal('${esc(m.id)}')" style="background:#2563eb;color:#fff;">${t('owner.open-reply','Buka & Balas')}</button></li>`;
    }).join('');
  }
  return list;
}
let notifLoading=false;
function renderNotifSheet(){
  const inbox=inboxCore(),notify=socialNotifyCore();
  const inboxItems=inbox?inbox.items():[];
  const teacher=inboxItems.filter(e=>e.kind==='teacher_assignment');
  const scholarships=inboxItems.filter(e=>e.kind==='scholarship_alert');
  const requests=Array.isArray(notifCachedRequests)?notifCachedRequests:[];
  const social=notify?notify.inbox():[];
  const invite=socialPendingInvite();
  const univNotifs=readUniversalRankNotifs();
  const total=teacher.length+scholarships.length+requests.length+social.length+univNotifs.length+(invite?1:0)+(B().getCachedOwnerMessages()&&B().getCachedOwnerMessages().length?B().getCachedOwnerMessages().length:0);
  const list=renderNotifListMarkup(teacher,requests,social,invite,scholarships,univNotifs);
  const loadingHtml=`<div class="notif-loading" data-testid="notif-loading"><span class="notif-spinner"></span><p style="font-size:13px;margin:0;font-weight:600;">${t('notif.loading','Memuat kabar terbaru...')}</p></div>`;
  const emptyHtml=`<p class="notif-empty" data-testid="notif-empty"><i data-lucide="bell-off" aria-hidden="true"></i>${t('notif.empty','Belum ada kabar. Tugas dari guru, teman baru, dan sorakan akan muncul di sini.')}</p>`;
  const mainContent=total?`<ul class="notif-list">${list}</ul>`:(notifLoading?loadingHtml:emptyHtml);
  const syncPill=notifLoading?`<span class="notif-spinner" style="width:13px;height:13px;border-width:2px;display:inline-block;vertical-align:middle;margin-left:6px;" title="Menyinkronkan..."></span>`:'';
  const html=`<div class="modal-mark">FIEZEL</div><div class="notif-sheet" data-testid="notif-sheet"><div class="notif-head"><h2 style="display:flex;align-items:center;">${t('notif.title','Notifikasi')}${syncPill}</h2>${total?`<button type="button" class="text-button notif-readall" onclick="notifMarkAllRead()" data-testid="notif-mark-all">${t('notif.mark-read','Tandai semua dibaca')}</button>`:''}</div>`+
    mainContent+
    `<div class="modal-actions"><button type="button" class="text-button" onclick="closeModal()" data-testid="notif-close">${t('modal.tutup','Tutup')}</button></div></div>`;
  const sheet=$('modalPanel')?.querySelector('.notif-sheet');
  if(B().getModalOpen()&&sheet){
    $('modalPanel').innerHTML=html;
    enhanceUI();
  }else{
    openModal(html);
  }
}
async function notifAcceptFriend(handle){
  const h=String(handle||'').trim().replace(/^@/,'').toLowerCase();
  if(!h)return;
  await decideFriendRequest(h,true);
  saveNotifCachedRequests(notifCachedRequests.filter(x=>String(x&&x.handle||'').toLowerCase()!==h));
  updateTemanBadge();
  refreshNotifBadge();
  if(B().getModalOpen()&&$('modalPanel')?.querySelector('.notif-sheet')){
    renderNotifSheet();
  }
}
async function notifRejectFriend(handle){
  const h=String(handle||'').trim().replace(/^@/,'').toLowerCase();
  if(!h)return;
  await decideFriendRequest(h,false);
  saveNotifCachedRequests(notifCachedRequests.filter(x=>String(x&&x.handle||'').toLowerCase()!==h));
  updateTemanBadge();
  refreshNotifBadge();
  if(B().getModalOpen()&&$('modalPanel')?.querySelector('.notif-sheet')){
    renderNotifSheet();
  }
}
async function openNotifications(){
  if(isTourActivelyLocking())return false;
  notifLoading=true;
  const notify=socialNotifyCore();
  renderNotifSheet();
  try{notify?.markAllRead()}catch(_){}
  try{inboxCore()?.markAllRead()}catch(_){}
  try{markOwnerMessagesRead()}catch(_){}
  try{markUniversalRankNotifsRead()}catch(_){}
  refreshNotifBadge();
  const core=socialCore();
  try{
    if(core&&typeof core.ensureAnon==='function')await core.ensureAnon();
  }catch(_){}
  try{
    await Promise.allSettled([
      inboxPoll(true),
      socialNotifyPoll(true),
      refreshFriendRequestCount(true),
      pollOwnerMessages(true),
      syncAndCheckUniversalLeaderboard({force:false,triggerNotif:true})
    ]);
  }catch(_){}
  finally{
    notifLoading=false;
    if(B().getModalOpen()&&$('modalPanel')?.querySelector('.notif-sheet')){
      renderNotifSheet();
      try{notify?.markAllRead()}catch(_){}
      try{inboxCore()?.markAllRead()}catch(_){}
      try{markOwnerMessagesRead()}catch(_){}
      try{markUniversalRankNotifsRead()}catch(_){}
      refreshNotifBadge();
    }
  }
  return true;
}
function openAssignmentFromNotif(id){
  const inbox=inboxCore(),e=inbox?(inbox.get(id)||inbox.get(String(id).replace(/^ta-/,''))):null;
  const aid=e?.aid||(e?.id?e.id.replace(/^ta-/,''):String(id).replace(/^ta-/,''));
  try{inbox?.markRead(e?.id||id)}catch(_){}
  closeModal();refreshNotifBadge();
  if(!e&&!aid)return false;
  /* Class-hub: tugas guru dibuka DI DALAM Kelas (runner), bukan dilempar ke Rencana hari ini. */
  if(e&&!e.aid&&aid)e.aid=aid;
  if(self.FiezelClassHub){
    try{
      if(e?.assignment&&self.FiezelTeacherStore?.acceptAssignmentPayload){
        self.FiezelTeacherStore.acceptAssignmentPayload(e.assignment);
      }
      self.FiezelClassHub.openAssignment(e.aid);
    }catch(_){}
    go('classroom');return true
  }
  try{self.FiezelLearnerFlow?.openAssignment?.(aid)}catch(_){}
  if(B().getState().view!=='learn')go('learn');
  return true;
}
function openScholarshipFromNotif(id){
  const inbox=inboxCore();
  try{inbox?.markRead(id)}catch(_){}
  closeModal();refreshNotifBadge();
  go('scholarships');
  return true;
}
window.openScholarshipFromNotif=openScholarshipFromNotif;
function notifMarkAllRead(){try{inboxCore()?.markAllRead()}catch(_){}try{socialNotifyCore()?.markAllRead()}catch(_){}try{markOwnerMessagesRead()}catch(_){}try{markUniversalRankNotifsRead()}catch(_){}closeModal();refreshNotifBadge();return true}
async function inboxPoll(force){
  const inbox=inboxCore();if(!inbox)return null;
  let r=null;try{r=await inbox.poll(force)}catch(_){r=null}
  if(r&&r.added&&r.added.length){
    const e=r.added[0];
    const text=FiezelI18n.t('notif.assignment-toast',{from:e.from||'guru',title:e.title||''});
    const visible=(()=>{try{return document.visibilityState==='visible'}catch(_){return true}})();
    if(visible)showToast(text);else socialNotifySystem(text,{kind:'teacher_assignment'});
    try{uiSfx('notif_general')||uiSfx('notif')||uiSfx('open')}catch(_){}
    try{if((B().getState().view==='learn'||B().getState().view==='home')&&!isInputActive()&&!B().getModalOpen())render()}catch(_){}
    try{if(B().getState().view==='classroom'&&!isInputActive())self.FiezelClassHub?.renderStudent?.()}catch(_){}
    if(B().getModalOpen()&&$('modalPanel')?.querySelector('.notif-sheet')){
      try{renderNotifSheet()}catch(_){}
    }
  }
  /* m025-365: tugas yang ditarik guru sudah keluar dari antrean (fiezel-inbox.js tarik()).
     Murid diberi satu kalimat, bukan dibiarkan bertanya ke mana tugasnya pergi. */
  if(r&&r.retracted&&r.retracted.length){
    const x=r.retracted[0];
    try{showToast(FiezelI18n.t('notif.tugas-ditarik',{title:x.title||''}))}catch(_){}
    try{if(B().getState().view==='classroom'&&!isInputActive())self.FiezelClassHub?.renderStudent?.()}catch(_){}
    if(B().getModalOpen()&&$('modalPanel')?.querySelector('.notif-sheet')){
      try{renderNotifSheet()}catch(_){}
    }
  }
  refreshNotifBadge();
  return r;
}
let notifPollTimer=null;
/* Detak murid memakai perencana yang SAMA dengan papan guru (features/notify/fiezel-sync-plan.js).
   Sebelum ini keduanya punya aturan sendiri, dan sisi guru sudah membuktikan mahalnya: satu
   penjaga yang ditaruh sebelum timer dipasang mematikan seluruh detak untuk sisa sesi tanpa
   satu pun pesan. Di sini penjaga itu hidup DI DALAM detak, bukan sebelum ia lahir. */
let notifSyncing=false,notifSyncingSince=0,notifFailStreak=0;
function notifReady(){
  try{if(navigator&&navigator.onLine===false)return false}catch(_){}
  try{
    const code=self.FiezelInbox?.classCode?.()||JSON.parse(localStorage.getItem('fiezel-onboarding-v1')||'{}').classCode;
    return !!code;
  }catch(_){return false}
}
function notifSyncPlan(){
  const o={mounted:!!document.body,syncing:notifSyncing,syncingSince:notifSyncingSince,hidden:(()=>{try{return document.visibilityState!=='visible'}catch(_){return false}})(),ready:notifReady(),failStreak:notifFailStreak,tickIndex:(Date.now()/NOTIF_POLL_MS|0),now:Date.now()};
  const P=self.FiezelSyncPlan;
  if(P&&typeof P.plan==='function')return P.plan(o);
  return !o.mounted?'idle':o.syncing?'skip':o.hidden?'skip':o.ready?'sync':'wait';
}
/* Satu ronde murid: tanya kabar guru, lalu susulkan laporan yang belum sampai. Keduanya diam —
   murid tidak punya tombol Sinkron dan memang tidak boleh punya: menyegarkan papan sendiri
   adalah tugas sistem, bukan pekerjaan rumah murid. */
async function notifSyncRound(){
  notifSyncing=true;notifSyncingSince=Date.now();
  try{
    const r=await inboxPoll(false);
    notifFailStreak=r===null?notifFailStreak:0;
    try{await refreshFriendRequestCount()}catch(_){}
  }catch(_){notifFailStreak++}
  finally{notifSyncing=false;notifSyncingSince=0}
}
/* 6 detik (NOTIF_POLL_MS=6000), diselaraskan untuk sinkronisasi tugas guru secara responsif.
   Permintaan teman dijaga throttle terpisah (FRIEND_REQ_MIN_GAP_MS=60000) dan notifikasi sosial
   oleh SOCIAL_NOTIFY_MIN_GAP_MS=90000 agar tidak membebani kueri D1. Lantai server penugasan
   adalah 5 detik (ASSIGN_LIMITS.LEARNER_POLL_MIN_INTERVAL_MS), dan timer ini diam total saat
   aplikasi tidak terlihat (visibilitychange). */
const NOTIF_POLL_MS=Number(B().NOTIF_POLL_MS)||6000;
function startNotifPolling(){
  if(notifPollTimer)return false;
  let ownerMsgNextAt=0,ownerMsgFailStreak=0,gemGrantNextAt=0,gemGrantFailStreak=0,dailyGemNextAt=0,dailyGemHistLen=-1,univRankNextAt=0;
  notifPollTimer=setInterval(()=>{
    const plan=notifSyncPlan();
    if(plan==='reset'){notifSyncing=false;notifSyncingSince=0}
    if(plan==='sync'||plan==='reset'){
      notifSyncRound();
      socialNotifyPoll(false);
      try{refreshFriendRequestCount()}catch(_){}
    }
    else if(typeof document==='undefined'||document.visibilityState==='visible'){
      try{if(navigator&&navigator.onLine!==false){socialNotifyPoll(false);refreshFriendRequestCount()}}catch(_){}
    }
    if(typeof document==='undefined'||document.visibilityState==='visible'){
      const now=Date.now();
      try{
        if(typeof navigator==='undefined'||navigator.onLine!==false){
          if(now>=ownerMsgNextAt){
            ownerMsgNextAt=now+60000;
            Promise.resolve(pollOwnerMessages(false)).then(ok=>{
              if(ok){ownerMsgFailStreak=0;ownerMsgNextAt=Date.now()+60000}
              else{ownerMsgFailStreak=Math.min(4,ownerMsgFailStreak+1);ownerMsgNextAt=Date.now()+Math.min(300000,30000*(1<<ownerMsgFailStreak))}
            }).catch(()=>{ownerMsgFailStreak=Math.min(4,ownerMsgFailStreak+1);ownerMsgNextAt=Date.now()+Math.min(300000,30000*(1<<ownerMsgFailStreak))});
          }
          if(now>=gemGrantNextAt){
            gemGrantNextAt=now+60000;
            Promise.resolve(checkPendingGemGrants(true)).then(ok=>{
              if(ok){gemGrantFailStreak=0;gemGrantNextAt=Date.now()+60000}
              else{gemGrantFailStreak=Math.min(4,gemGrantFailStreak+1);gemGrantNextAt=Date.now()+Math.min(300000,30000*(1<<gemGrantFailStreak))}
            }).catch(()=>{gemGrantFailStreak=Math.min(4,gemGrantFailStreak+1);gemGrantNextAt=Date.now()+Math.min(300000,30000*(1<<gemGrantFailStreak))});
          }
          if(now>=univRankNextAt){
            univRankNextAt=now+300000;
            Promise.resolve(syncAndCheckUniversalLeaderboard({force:false,triggerNotif:true})).catch(()=>{});
          }
        }
        const hLen=Array.isArray(B().getState()?.history)?B().getState().history.length:0;
        const drDone=Boolean(B().getState()?.dailyRewards?.loginBonusClaimed&&B().getState()?.dailyRewards?.study10MinClaimed&&B().getState()?.dailyRewards?.date===studyDayKey(now,B().getState()));
        if(!drDone&&(hLen!==dailyGemHistLen||now>=dailyGemNextAt)){
          dailyGemHistLen=hLen;dailyGemNextAt=now+30000;
          checkDailyGemRewards(true);
        }
      }catch(_){}
    }
  },NOTIF_POLL_MS);
  notifPollTimer?.unref?.();
  try{
    document.addEventListener('visibilitychange',()=>{
      try{if(document.visibilityState!=='visible')return}catch(_){return}
      inboxPoll(true);socialNotifyPoll(true);try{refreshFriendRequestCount()}catch(_){};try{checkPendingGemGrants(false)}catch(_){};try{checkDailyGemRewards(false)}catch(_){};try{pollOwnerMessages(true)}catch(_){}
    });
    self.addEventListener?.('focus',()=>{inboxPoll(true);socialNotifyPoll(true);try{refreshFriendRequestCount()}catch(_){};try{checkPendingGemGrants(false)}catch(_){};try{pollOwnerMessages(true)}catch(_){}});
    if(typeof BroadcastChannel!=='undefined'){
      const bc=new BroadcastChannel('fiezel-assignment-sync');
      bc.onmessage=(ev)=>{
        if(ev&&ev.data&&(ev.data.type==='assignment-created'||ev.data.type==='assignment-retracted'||ev.data.type==='poll-now')){
          inboxPoll(true);
        }
      };
      const sc=new BroadcastChannel('fiezel-social-sync');
      sc.onmessage=(ev)=>{
        try{
          socialSummaryAt=0;
          try{refreshFriendRequestCount(true)}catch(_){}
          try{socialNotifyPoll(true)}catch(_){}
          if(B().getState().view==='online'&&onlineTab==='teman')renderOnlineTab();
          else if(B().getState().view==='home')refreshSocialSummaryCard();
        }catch(_){}
      };
    }
    window.addEventListener?.('storage',(ev)=>{
      if(ev&&(ev.key==='fiezel-assignment-sync'||ev.key==='fiezel-inbox-v1'||ev.key==='fiezel-onboarding-v1')){
        inboxPoll(true);
      }
      if(ev&&(ev.key==='fiezel-social-sync-v1'||ev.key==='fz_notif_cached_requests'||ev.key==='fiezel-social-invite-last-v1'||ev.key==='fiezel-social-notify-last-v1')){
        socialSummaryAt=0;
        try{refreshFriendRequestCount(true)}catch(_){}
        try{socialNotifyPoll(true)}catch(_){}
        if(B().getState().view==='online'&&onlineTab==='teman')renderOnlineTab();
        else if(B().getState().view==='home')refreshSocialSummaryCard();
      }
    });
  }catch(_){}
  inboxPoll(true);
  try{refreshFriendRequestCount()}catch(_){}
  try{const tUniv=setTimeout(()=>{try{syncAndCheckUniversalLeaderboard({force:false,triggerNotif:true})}catch(_){}},1200);tUniv?.unref?.()}catch(_){}
  return true;
}
window.openNotifications=openNotifications;window.renderNotifSheet=renderNotifSheet;window.notifAcceptFriend=notifAcceptFriend;window.notifRejectFriend=notifRejectFriend;window.openAssignmentFromNotif=openAssignmentFromNotif;window.notifMarkAllRead=notifMarkAllRead;window.refreshNotifBadge=refreshNotifBadge;window.inboxPoll=inboxPoll;window.checkPendingGemGrants=checkPendingGemGrants;window.checkDailyGemRewards=checkDailyGemRewards;window.showGemRewardModal=showGemRewardModal;window.pollOwnerMessages=pollOwnerMessages;window.openOwnerMessageModal=openOwnerMessageModal;window.sendOwnerMessageReply=sendOwnerMessageReply;window.markOwnerMessagesRead=markOwnerMessagesRead;
  root.FiezelSocialUi = Object.assign(root.FiezelSocialUi || {}, { onlineTabs, onlineTemanTabLabel, storeSocialInvite, getStoredSocialInvite, socialCore, socialMicroMoment, openOnlineView, instantBoardSkeletonMarkup, getCachedSocialPapanSyncMarkup, warmOnlineTabsInBackground, cropImageFileToAvatarDataUrl, tactileProfileCockpitMarkup, onlineView, socialOfflineCard, socialFlagOffCard, renderOnlineTab, rememberSocialHandle, storedSocialHandle, socialHandleCandidates, registerStudentOnce, maybeRegisterStudentOnce, maybeSyncLearnerSocialHandle, effectiveLearnerSocialHandle, registerStudentFromSettings, studentRegistrationMarkup, socialProfilMarkup, socialCreateProfile, socialClassCardMarkup, socialNeedProfileCard, socialTemanMarkup, socialMintInvite, socialCopyInvite, socialShareInvite, socialRedeem, socialOpenCheer, socialSendCheer, readUniversalRankNotifs, writeUniversalRankNotifs, universalRankUnreadCount, markUniversalRankNotifsRead, pushDailyTopRankNotif, computeLocalUniversalFallbackPayload, syncAndCheckUniversalLeaderboard, socialBoardTabsMarkup, univAvatarMarkup, renderUniversalBoardFromData, universalLeaderboardMarkup, socialBoardRows, renderLeagueBoardFromRes, renderFriendsBoardFromRes, socialPapanMarkup, socialToggleHidden, socialSummaryCardMarkup, socialSummaryBody, refreshSocialSummaryCard, socialSummaryPaint, socialHomeMarkup, socialHomeBody, learnerClassCode, updateTopbarClassState, openAddFriendModal, stopQrScanner, ensureQrDecoderLoaded, startQrVideoScan, tickQrScan, parseFriendHandleFromQr, handleScannedQrResult, handleQrFilePicked, openFriendConnectModal, openQrScanner, socialAddByInput, loadConnectRequests, decideFriendRequestInModal, socialAddByHandle, saveNotifCachedRequests, refreshFriendRequestCount, friendRequestRow, openFriendRequestsModal, renderFriendRequests, decideFriendRequest, socialQrCore, socialProfileUrl, socialCopyWithFallback, socialCopyId, openProfileQr, socialDownloadQr, socialShareProfile, cleanFriendUrl, socialFriendParam, friendLinkBoot, socialFriendLinkSheet, socialFriendAskHandleThenAdd, socialFriendCreateThenAdd, socialFriendFromLink, socialAjakVoice, updateTemanBadge, openJoinClassModal, saveClassCode, joinClassWithCode, leaveClassCode, socialHomeOpenInvite, socialHomeOpenOnline, inviteLink, socialNotifyCore, isStandaloneApp, isIosPlatform, socialShouldOfferInstall, socialInstallNudgeMarkup, socialPromptInstall, socialInviteBoot, maybeOpenSocialInviteSheet, socialInviteSheetShell, socialInvitePaint, openSocialInviteSheet, socialInviteLater, socialInviteAccept, socialInviteNoticeMarkup, socialInviteAskHandle, socialInviteCreateThenAccept, socialInviteRedeem, socialInviteOpenFriends, socialInviteOpenDuel, openDuelModal, socialNotifyPoll, broadcastSocialSync, socialNotifyResync, socialNotifyAnnounce, socialNotifyText, socialNotifySystem, armSocialInviteSheet, socialUnreadCount, socialPendingInvite, inboxCore, notifUnreadTotal, isInputActive, refreshNotifBadge, notifTimeLabel, notifItemMarkup, openUniversalLeaderboardFromNotif, renderNotifListMarkup, renderNotifSheet, notifAcceptFriend, notifRejectFriend, openNotifications, openAssignmentFromNotif, openScholarshipFromNotif, notifMarkAllRead, inboxPoll, notifReady, notifSyncPlan, notifSyncRound, startNotifPolling });
  root.onlineTabs = onlineTabs;
  root.onlineTemanTabLabel = onlineTemanTabLabel;
  root.storeSocialInvite = storeSocialInvite;
  root.getStoredSocialInvite = getStoredSocialInvite;
  root.socialCore = socialCore;
  root.socialMicroMoment = socialMicroMoment;
  root.openOnlineView = openOnlineView;
  root.instantBoardSkeletonMarkup = instantBoardSkeletonMarkup;
  root.getCachedSocialPapanSyncMarkup = getCachedSocialPapanSyncMarkup;
  root.warmOnlineTabsInBackground = warmOnlineTabsInBackground;
  root.cropImageFileToAvatarDataUrl = cropImageFileToAvatarDataUrl;
  root.tactileProfileCockpitMarkup = tactileProfileCockpitMarkup;
  root.onlineView = onlineView;
  root.socialOfflineCard = socialOfflineCard;
  root.socialFlagOffCard = socialFlagOffCard;
  root.renderOnlineTab = renderOnlineTab;
  root.rememberSocialHandle = rememberSocialHandle;
  root.storedSocialHandle = storedSocialHandle;
  root.socialHandleCandidates = socialHandleCandidates;
  root.registerStudentOnce = registerStudentOnce;
  root.maybeRegisterStudentOnce = maybeRegisterStudentOnce;
  root.maybeSyncLearnerSocialHandle = maybeSyncLearnerSocialHandle;
  root.effectiveLearnerSocialHandle = effectiveLearnerSocialHandle;
  root.registerStudentFromSettings = registerStudentFromSettings;
  root.studentRegistrationMarkup = studentRegistrationMarkup;
  root.socialProfilMarkup = socialProfilMarkup;
  root.socialCreateProfile = socialCreateProfile;
  root.socialClassCardMarkup = socialClassCardMarkup;
  root.socialNeedProfileCard = socialNeedProfileCard;
  root.socialTemanMarkup = socialTemanMarkup;
  root.socialMintInvite = socialMintInvite;
  root.socialCopyInvite = socialCopyInvite;
  root.socialShareInvite = socialShareInvite;
  root.socialRedeem = socialRedeem;
  root.socialOpenCheer = socialOpenCheer;
  root.socialSendCheer = socialSendCheer;
  root.readUniversalRankNotifs = readUniversalRankNotifs;
  root.writeUniversalRankNotifs = writeUniversalRankNotifs;
  root.universalRankUnreadCount = universalRankUnreadCount;
  root.markUniversalRankNotifsRead = markUniversalRankNotifsRead;
  root.pushDailyTopRankNotif = pushDailyTopRankNotif;
  root.computeLocalUniversalFallbackPayload = computeLocalUniversalFallbackPayload;
  root.syncAndCheckUniversalLeaderboard = syncAndCheckUniversalLeaderboard;
  root.socialBoardTabsMarkup = socialBoardTabsMarkup;
  root.univAvatarMarkup = univAvatarMarkup;
  root.renderUniversalBoardFromData = renderUniversalBoardFromData;
  root.universalLeaderboardMarkup = universalLeaderboardMarkup;
  root.socialBoardRows = socialBoardRows;
  root.renderLeagueBoardFromRes = renderLeagueBoardFromRes;
  root.renderFriendsBoardFromRes = renderFriendsBoardFromRes;
  root.socialPapanMarkup = socialPapanMarkup;
  root.socialToggleHidden = socialToggleHidden;
  root.socialSummaryCardMarkup = socialSummaryCardMarkup;
  root.socialSummaryBody = socialSummaryBody;
  root.refreshSocialSummaryCard = refreshSocialSummaryCard;
  root.socialSummaryPaint = socialSummaryPaint;
  root.socialHomeMarkup = socialHomeMarkup;
  root.socialHomeBody = socialHomeBody;
  root.learnerClassCode = learnerClassCode;
  root.updateTopbarClassState = updateTopbarClassState;
  root.openAddFriendModal = openAddFriendModal;
  root.stopQrScanner = stopQrScanner;
  root.ensureQrDecoderLoaded = ensureQrDecoderLoaded;
  root.startQrVideoScan = startQrVideoScan;
  root.tickQrScan = tickQrScan;
  root.parseFriendHandleFromQr = parseFriendHandleFromQr;
  root.handleScannedQrResult = handleScannedQrResult;
  root.handleQrFilePicked = handleQrFilePicked;
  root.openFriendConnectModal = openFriendConnectModal;
  root.openQrScanner = openQrScanner;
  root.socialAddByInput = socialAddByInput;
  root.loadConnectRequests = loadConnectRequests;
  root.decideFriendRequestInModal = decideFriendRequestInModal;
  root.socialAddByHandle = socialAddByHandle;
  root.saveNotifCachedRequests = saveNotifCachedRequests;
  root.refreshFriendRequestCount = refreshFriendRequestCount;
  root.friendRequestRow = friendRequestRow;
  root.openFriendRequestsModal = openFriendRequestsModal;
  root.renderFriendRequests = renderFriendRequests;
  root.decideFriendRequest = decideFriendRequest;
  root.socialQrCore = socialQrCore;
  root.socialProfileUrl = socialProfileUrl;
  root.socialCopyWithFallback = socialCopyWithFallback;
  root.socialCopyId = socialCopyId;
  root.openProfileQr = openProfileQr;
  root.socialDownloadQr = socialDownloadQr;
  root.socialShareProfile = socialShareProfile;
  root.cleanFriendUrl = cleanFriendUrl;
  root.socialFriendParam = socialFriendParam;
  root.friendLinkBoot = friendLinkBoot;
  root.socialFriendLinkSheet = socialFriendLinkSheet;
  root.socialFriendAskHandleThenAdd = socialFriendAskHandleThenAdd;
  root.socialFriendCreateThenAdd = socialFriendCreateThenAdd;
  root.socialFriendFromLink = socialFriendFromLink;
  root.socialAjakVoice = socialAjakVoice;
  root.updateTemanBadge = updateTemanBadge;
  root.openJoinClassModal = openJoinClassModal;
  root.saveClassCode = saveClassCode;
  root.joinClassWithCode = joinClassWithCode;
  root.leaveClassCode = leaveClassCode;
  root.socialHomeOpenInvite = socialHomeOpenInvite;
  root.socialHomeOpenOnline = socialHomeOpenOnline;
  root.inviteLink = inviteLink;
  root.socialNotifyCore = socialNotifyCore;
  root.isStandaloneApp = isStandaloneApp;
  root.isIosPlatform = isIosPlatform;
  root.socialShouldOfferInstall = socialShouldOfferInstall;
  root.socialInstallNudgeMarkup = socialInstallNudgeMarkup;
  root.socialPromptInstall = socialPromptInstall;
  root.socialInviteBoot = socialInviteBoot;
  root.maybeOpenSocialInviteSheet = maybeOpenSocialInviteSheet;
  root.socialInviteSheetShell = socialInviteSheetShell;
  root.socialInvitePaint = socialInvitePaint;
  root.openSocialInviteSheet = openSocialInviteSheet;
  root.socialInviteLater = socialInviteLater;
  root.socialInviteAccept = socialInviteAccept;
  root.socialInviteNoticeMarkup = socialInviteNoticeMarkup;
  root.socialInviteAskHandle = socialInviteAskHandle;
  root.socialInviteCreateThenAccept = socialInviteCreateThenAccept;
  root.socialInviteRedeem = socialInviteRedeem;
  root.socialInviteOpenFriends = socialInviteOpenFriends;
  root.socialInviteOpenDuel = socialInviteOpenDuel;
  root.openDuelModal = openDuelModal;
  root.socialNotifyPoll = socialNotifyPoll;
  root.broadcastSocialSync = broadcastSocialSync;
  root.socialNotifyResync = socialNotifyResync;
  root.socialNotifyAnnounce = socialNotifyAnnounce;
  root.socialNotifyText = socialNotifyText;
  root.socialNotifySystem = socialNotifySystem;
  root.armSocialInviteSheet = armSocialInviteSheet;
  root.socialUnreadCount = socialUnreadCount;
  root.socialPendingInvite = socialPendingInvite;
  root.inboxCore = inboxCore;
  root.notifUnreadTotal = notifUnreadTotal;
  root.isInputActive = isInputActive;
  root.refreshNotifBadge = refreshNotifBadge;
  root.notifTimeLabel = notifTimeLabel;
  root.notifItemMarkup = notifItemMarkup;
  root.openUniversalLeaderboardFromNotif = openUniversalLeaderboardFromNotif;
  root.renderNotifListMarkup = renderNotifListMarkup;
  root.renderNotifSheet = renderNotifSheet;
  root.notifAcceptFriend = notifAcceptFriend;
  root.notifRejectFriend = notifRejectFriend;
  root.openNotifications = openNotifications;
  root.openAssignmentFromNotif = openAssignmentFromNotif;
  root.openScholarshipFromNotif = openScholarshipFromNotif;
  root.notifMarkAllRead = notifMarkAllRead;
  root.inboxPoll = inboxPoll;
  root.notifReady = notifReady;
  root.notifSyncPlan = notifSyncPlan;
  root.notifSyncRound = notifSyncRound;
  root.startNotifPolling = startNotifPolling;
})(typeof self !== 'undefined' ? self : globalThis);
