/* Optum plain HTML frontend. Replaces the React/Next client components with DOM + fetch. */
'use strict';

const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
const root = $('#app');
const topbarRoot = $('#site-topbar');

const PARTS = ['Head', 'Torso', 'Left arm', 'Right arm', 'Left leg', 'Right leg'];
const PART_BOXES = [
  { left: 76, top: 11, width: 44, height: 44 },
  { left: 52, top: 63, width: 88, height: 88 },
  { left: 148, top: 63, width: 40, height: 88 },
  { left: 4, top: 63, width: 40, height: 88 },
  { left: 100, top: 157, width: 40, height: 88 },
  { left: 52, top: 157, width: 40, height: 88 },
];

const BRICK_COLORS = {
  1:['White','#f2f3f3'],208:['Light stone grey','#e5e4df'],194:['Medium stone grey','#a3a2a5'],
  199:['Dark stone grey','#635f62'],26:['Black','#1b2a35'],21:['Bright red','#c4281c'],
  24:['Bright yellow','#f5cd30'],226:['Cool yellow','#fdea8d'],23:['Bright blue','#0d69ac'],
  107:['Bright bluish green','#008f9c'],102:['Medium blue','#6e99ca'],11:['Pastel blue','#80bbdb'],
  45:['Light blue','#b4d2e4'],135:['Sand blue','#74869d'],106:['Bright orange','#da8541'],
  105:['Br. yellowish orange','#e29b40'],141:['Earth green','#27462d'],28:['Dark green','#287f47'],
  37:['Bright green','#4b974b'],119:['Br. yellowish green','#a4bd47'],29:['Medium green','#a1c48c'],
  151:['Sand green','#789082'],38:['Dark orange','#a05f35'],192:['Reddish brown','#694028'],
  104:['Bright violet','#6b327c'],9:['Light reddish violet','#e8bac8'],101:['Medium red','#da867a'],
  5:['Brick yellow','#d7c59a'],153:['Sand red','#957977'],217:['Brown','#7c5c46'],18:['Nougat','#cc8e69'],
  125:['Light orange','#eab892'],1001:['Institutional white','#f8f8f8'],1002:['Mid gray','#cdcdcd'],
  1003:['Really black','#111111'],1004:['Really red','#ff0000'],1005:['Deep orange','#ffb000'],
  1006:['Alder','#b480ff'],1007:['Dusty Rose','#a34b4b'],1008:['Olive','#c1be42']
};
const brickColor = id => BRICK_COLORS[id] ? {name:BRICK_COLORS[id][0],rgb:BRICK_COLORS[id][1]} : {name:`Color ${id}`,rgb:'#888888'};
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const plays = n => n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1_000 ? `${(n / 1_000).toFixed(1)}K` : String(n);
const joined = date => new Date(date).toLocaleDateString(undefined,{year:'numeric',month:'short',day:'numeric'});
function lastSeen(date) {
  const minutes = Math.round((Date.now() - new Date(date).getTime()) / 60000);
  if (minutes < 60) return `${Math.max(1, minutes)} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} h ago`;
  return joined(date);
}
function formatSize(bytes) { return bytes >= 1024*1024 ? `${(bytes/1024/1024).toFixed(1)} MB` : `${Math.ceil(bytes/1024)} KB`; }
function number(n) { return Number(n || 0).toLocaleString('en-US'); }
function plural(n, word) { return `${number(n)} ${word}${n === 1 ? '' : 's'}`; }

async function api(path, body, method) {
  try {
    const response = await fetch(path, {
      method: method ?? (body ? 'POST' : 'GET'),
      headers: body ? {'Content-Type':'application/json'} : undefined,
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
      cache: 'no-store'
    });
    if (response.status === 429) return {ok:false,status:429,data:{error:'Too many tries. Wait a minute and try again.'}};
    const text = await response.text();
    let data = {};
    try { data = text ? JSON.parse(text) : {}; } catch { data = {error:text}; }
    return {ok:response.ok,status:response.status,data};
  } catch {
    return {ok:false,status:0,data:{error:'Could not reach the server.'}};
  }
}
async function logIn(username,password,signUp=false) {
  const result = await api(signUp ? '/api/auth/signup' : '/api/auth/login',{username:username.trim(),password});
  if (result.ok) window.location.assign('/home');
  return result;
}
async function logOut() { await api('/api/auth/logout',{}); window.location.assign('/'); }
function headshot(id,size=72,online=false,alt='') {
  return `<img src="/api/users/${encodeURIComponent(id)}/headshot" alt="${esc(alt)}" width="${size}" height="${size}" class="headshot${online?' headshot-online':''}" loading="lazy">`;
}
function playerTile(player) {
  const id = player.id ?? player.UserId;
  const username = player.username ?? player.Username;
  const online = player.online ?? player.OnlineStatus?.LocationOrLastSeen === 'Online';
  return `<a href="/users/${encodeURIComponent(id)}" class="friend">${headshot(id,72,online)}<span class="friend-name">${esc(username)}</span></a>`;
}
function gameCard(game) {
  const count = Number(game.PlayerCount || 0);
  return `<a href="/games/${encodeURIComponent(game.PlaceID)}" class="game-card"><div class="game-card-image" aria-hidden="true"></div><div class="game-card-body"><div class="game-card-name" title="${esc(game.Name)}">${esc(game.Name)}</div><div class="game-card-meta">${count > 0 ? `${number(count)} playing` : `${plays(count)} Online`}</div><div class="game-card-meta">by ${esc(game.CreatorName)}</div></div></a>`;
}
function gameRow(games, empty) {
  if (games === null) return '<div class="game-empty">Loading…</div>';
  if (!games.length) return `<div class="game-empty">${esc(empty)}</div>`;
  return `<div class="game-row">${games.map(gameCard).join('')}</div>`;
}
function notice(message, error=false) { return message ? `<p class="${error?'form-error':'form-ok'}" role="${error?'alert':'status'}">${esc(message)}</p>` : ''; }
function page(content, extraClass='') { root.innerHTML = `<div class="page ${extraClass}"><div class="page-inner">${content}</div></div>`; }
function setTitle(title) { document.title = `${title} | Optum`; }

function renderTopbar(me) {
  if (!topbarRoot) return;
  const path = window.location.pathname;
  const nav = [['/home','Home'],['/games','Games'],['/catalog','Catalog'],['/develop','Develop'],['/download','Download']];
  topbarRoot.innerHTML = `<header class="rbx-header-2016"><div class="header-inner">
    <button type="button" class="header-menu-toggle" aria-label="Menu"><span class="icon-nav-menu"></span></button>
    <a href="${me?'/home':'/'}" class="header-logo" aria-label="Optum home"><img src="/Logo.svg" alt="Optum"></a>
    <nav class="header-nav">${nav.map(([href,label])=>`<a href="${href}" class="header-nav-link${path.startsWith(href)?' active':''}">${label}</a>`).join('')}</nav>
    <div class="header-right"><form class="header-search" id="site-search"><input type="search" name="search" placeholder="Search" aria-label="Search games"><button type="submit" class="header-search-btn" aria-label="Search"><span class="icon-nav-search-white"></span></button></form>
    <div class="header-account">${me ? `<a href="/users/${me.id}" class="header-signup header-me">${headshot(me.id,24,false,'')} ${esc(me.username)}</a><span class="header-or"><img src="/optonium_symbol.svg" alt="${esc(me.robux)} Robux" style="height:15px;vertical-align:middle;margin-right:2px"> ${number(me.robux)}</span><button type="button" class="header-login-btn" id="logout-button">Log Out</button>` : `<a href="/" class="header-signup">Sign Up</a><span class="header-or">or</span><button type="button" class="header-login-btn" id="login-toggle">Log In</button><form class="header-login-dropdown" id="header-login" hidden><label for="header-username">Username</label><input id="header-username" autocomplete="username" maxlength="20" required><label for="header-password">Password</label><input id="header-password" type="password" autocomplete="current-password" required><p class="header-login-error" id="header-login-error" role="alert"></p><button type="submit" class="header-login-submit">Log In</button><div class="header-login-links"><a href="/">Sign up</a></div></form>`}</div></div></div></header>`;
  const menu = $('.header-menu-toggle',topbarRoot);
  menu?.addEventListener('click',()=>$('.header-nav',topbarRoot)?.classList.toggle('open'));
  $('#site-search',topbarRoot)?.addEventListener('submit',e=>{e.preventDefault();const q=$('input',e.currentTarget).value.trim();location.href=q?`/games?keyword=${encodeURIComponent(q)}`:'/games';});
  $('#logout-button',topbarRoot)?.addEventListener('click',logOut);
  $('#login-toggle',topbarRoot)?.addEventListener('click',()=>{const form=$('#header-login',topbarRoot);form.hidden=!form.hidden;});
  $('#header-login',topbarRoot)?.addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget;const error=$('#header-login-error',form);error.textContent='';const result=await logIn($('#header-username',form).value,$('#header-password',form).value);if(!result.ok)error.textContent=result.data.error||'Could not log in.';});
}

function renderAuth() {
  setTitle('Sign Up');
  root.innerHTML = `<div class="auth-page"><div class="auth-card"><img src="/Logo.svg" alt="Logo" class="auth-logo"><form id="auth-form"><div class="auth-input-group"><label for="username" class="auth-label">Username</label><input id="username" name="username" type="text" class="auth-input" placeholder="diddy" autocomplete="username" maxlength="20" required></div><div class="auth-input-group"><label for="password" class="auth-label">Password</label><input id="password" name="password" type="password" class="auth-input" placeholder="••••••••" autocomplete="current-password" required></div><p class="auth-hint" id="auth-message" role="alert"></p><div class="auth-button-row"><button type="button" class="auth-btn auth-btn-signup" id="signup-button">Sign up</button><button type="submit" class="auth-btn auth-btn-login" id="login-button">Log in</button></div></form></div></div>`;
  const submit = async signUp => {
    const username=$('#username').value, password=$('#password').value, message=$('#auth-message');
    if(!username.trim()||!password){message.textContent='Enter a username and a password.';return;}
    $('#signup-button').disabled=$('#login-button').disabled=true;message.textContent='';
    const result=await api(signUp?'/api/auth/signup':'/api/auth/login',{username:username.trim(),password});
    $('#signup-button').disabled=$('#login-button').disabled=false;
    if(result.ok) location.assign('/home'); else message.textContent=result.data.error||'Something went wrong.';
  };
  $('#auth-form').addEventListener('submit',e=>{e.preventDefault();submit(false);});
  $('#signup-button').addEventListener('click',()=>submit(true));
}

async function renderHome(me) {
  setTitle('Home');
  if(!me){location.replace('/');return;}
  page('<p class="page-muted">Loading…</p>');
  const [recentR,favoriteR,friendsR]=await Promise.all([
    api('/games/moreresultsuncached-json?sortFilter=MyRecent&StartRows=0&MaxRows=12'),
    api('/games/moreresultsuncached-json?sortFilter=MyFavorite&StartRows=0&MaxRows=12'),
    api(`/friends/json?userId=${me.id}&currentPage=0&pageSize=24&friendsType=1`)
  ]);
  const recent=recentR.ok?recentR.data:[], favorites=favoriteR.ok?favoriteR.data:[], friends=friendsR.ok?(friendsR.data.Friends||[]):[];
  page(`<div class="header-row"><a href="/users/${me.id}" aria-label="Your profile" class="plr-icon">${headshot(me.id,100,false,`${me.username}'s avatar`)}</a><h1>Welcome, ${esc(me.username)}!</h1></div><h2>Friends (${friends.length})</h2><div class="panel">${friends.length?`<div class="friend-row">${friends.map(playerTile).join('')}</div>`:'<div class="game-empty">No friends yet. Friend people you meet in games.</div>'}</div><h2>Recently Played</h2>${gameRow(recent,'Nothing yet. Pick something from Games.')}<h2>Favorites</h2>${gameRow(favorites,'No favorites yet.')}`);
}

async function renderGames() {
  setTitle('Games');
  const keyword=new URLSearchParams(location.search).get('keyword')||'';
  if(keyword){
    page(`<h1>Results for “${esc(keyword)}”</h1>${gameRow(null,'No games found.')}`);
    const result=await api(`/games/list-json?keyword=${encodeURIComponent(keyword)}&StartRows=0&MaxRows=60`);
    page(`<h1>Results for “${esc(keyword)}”</h1>${gameRow(result.ok?result.data:[],'No games found.')}`);return;
  }
  page('<h1>Games</h1><div class="game-empty">Loading…</div>');
  const sortsResult=await api('/games/default-sorts');
  if(!sortsResult.ok){page('<h1>Games</h1><div class="game-empty">Could not load games.</div>');return;}
  const sections=await Promise.all((sortsResult.data||[]).map(async sort=>{
    const result=await api(`/games/list-json?sortFilter=${encodeURIComponent(sort.Id)}&StartRows=0&MaxRows=12`);
    return `<section><h2>${esc(sort.Name)}</h2>${gameRow(result.ok?result.data:[],'No games here yet.')}</section>`;
  }));
  page(`<h1>Games</h1>${sections.join('')}`);
}

async function renderGameDetail(me) {
  const id=decodeURIComponent(location.pathname.split('/').filter(Boolean).pop()||'');
  setTitle('Game'); page('<p class="page-muted">Loading…</p>');
  const result=await api(`/places/api-get-details?assetId=${encodeURIComponent(id)}`);
  if(!result.ok){page('<h1>Game not found</h1><a href="/games">Back to Games</a>');return;}
  let game=result.data, servers=[];
  const loadServers=await api(`/Games/GetGameInstancesJson?placeId=${game.AssetId}&startIndex=0`);
  if(loadServers.ok) servers=loadServers.data.Collection||[];
  const render=()=>{
    setTitle(game.Name);
    page(`<div class="game-header"><div class="game-thumb" aria-hidden="true"></div><div class="panel game-side"><h1>${esc(game.Name)}</h1><p class="page-muted">By <a href="/users/${game.BuilderId}">${esc(game.Builder)}</a></p><p style="margin:12px 0">Play it on your Xbox 360 in Optium: it is under Games there.</p><a href="/download" class="btn btn-primary btn-wide">Get Optium</a><div class="vote-row"><button type="button" class="btn btn-secondary${game.UserVote===true?' on':''}" id="vote-up" ${!me?'disabled':''} aria-pressed="${game.UserVote===true}">tuff ${number(game.TotalUpVotes)}</button><button type="button" class="btn btn-secondary${game.UserVote===false?' on':''}" id="vote-down" ${!me?'disabled':''} aria-pressed="${game.UserVote===false}">slop ${number(game.TotalDownVotes)}</button><button type="button" class="btn btn-secondary${game.IsFavoritedByUser?' on':''}" id="favorite-button" ${!me?'disabled':''} aria-pressed="${!!game.IsFavoritedByUser}">★ ${number(game.FavoritedCount)}</button></div>${!me?'<p class="page-muted" style="margin-top:8px">Log in to vote and favorite.</p>':''}</div></div><div class="panel" style="margin-top:16px"><div class="game-stats"><div><div class="game-stat-value">${number(game.OnlineCount)}</div><div class="game-stat-label">Playing</div></div><div><div class="game-stat-value">${esc(plays(game.VisitedCount))}</div><div class="game-stat-label">Visits</div></div><div><div class="game-stat-value">${number(game.MaxPlayers)}</div><div class="game-stat-label">Server size</div></div><div><div class="game-stat-value">${esc(game.Updated)}</div><div class="game-stat-label">Updated</div></div></div></div><h2>Description</h2><div class="panel"><p style="white-space:pre-wrap">${esc(game.Description||'No description.')}</p></div><h2>Servers</h2><div class="panel">${servers.length?servers.map(s=>`<p>${(s.CurrentPlayers||[]).length} of ${number(s.Capacity)} players</p>`).join(''):'<div class="game-empty">No servers running. One starts when someone joins.</div>'}</div>`);
    const vote=async up=>{const value=game.UserVote===up?'null':String(up);await api(`/voting/vote?assetId=${game.AssetId}&vote=${value}`,{});await reload();};
    const favorite=async()=>{await api(`/favorite/toggle?assetID=${game.AssetId}`,{});await reload();};
    $('#vote-up')?.addEventListener('click',()=>vote(true));$('#vote-down')?.addEventListener('click',()=>vote(false));$('#favorite-button')?.addEventListener('click',favorite);
  };
  const reload=async()=>{const r=await api(`/places/api-get-details?assetId=${encodeURIComponent(id)}`);if(r.ok){game=r.data;render();}};
  render();
}

async function renderDownload() {
  setTitle('Download');
  page(`<h1>Download Optium</h1><p class="page-muted">Optium is Optum for the Xbox 360.</p><h2>Files</h2><div class="panel"><div class="game-empty">Loading…</div></div><h2>Installing on the Xbox 360</h2><div class="panel"><ol class="steps"><li>You need a console that runs unsigned code (RGH or JTAG) with Aurora, FreeStyle Dash or XeXMenu.</li><li>Unzip the download and copy the Optium folder to the console’s hard drive or a USB stick.</li><li>Start <code>default.xex</code> from the dashboard.</li><li>Sign in with your Optum username and password. No account yet? Sign up on this site first.</li></ol><p class="page-muted" style="margin-top:8px">Heavy games run better at 480p: set <code>&lt;Resolution&gt;480p&lt;/Resolution&gt;</code> in <code>AppSettings.xml</code> next to <code>default.xex</code>.</p></div>`);
  const result=await api('/api/downloads');const files=result.ok?result.data:[];
  const list=files.length?`<ul class="download-list">${files.map(f=>`<li><span>${esc(f.name)} <span class="page-muted">(${formatSize(f.size)})</span></span><a class="btn btn-primary" href="${esc(f.url)}" download>Download</a></li>`).join('')}</ul>`:'<div class="game-empty">No downloads yet. Check back soon.</div>';
  $('.panel').innerHTML=list;
}

async function renderSettings(me) {
  setTitle('Settings');if(!me){location.replace('/');return;}page('<p class="page-muted">Loading…</p>');
  const result=await api('/api/settings');if(!result.ok){page('<h1>Settings</h1><p class="form-error">Could not load your settings.</p>');return;}
  const settings=result.data;let blurb=settings.blurb||'';let busy=false;
  page(`<h1>Settings</h1><p class="page-muted">Signed in as <a href="/users/${settings.id}">${esc(settings.username)}</a>, joined ${esc(joined(settings.createdAt))}.</p><h2>Avatar</h2><div class="panel settings-avatar"><div class="settings-avatar-preview"><img src="/api/users/${settings.id}/avatar?t=${Date.now()}" alt="Your avatar" width="300" height="300" class="profile-avatar"></div><div class="settings-avatar-editor"><p class="page-muted">Your avatar is drawn from the six body colours you choose. Open the avatar editor to change them.</p><div class="profile-actions"><a href="/avatar" class="btn btn-primary">Edit avatar</a><a href="/users/${settings.id}" class="btn btn-secondary">View profile</a></div></div></div><h2>About</h2><form class="panel" id="blurb-form"><label class="field"><span>Shown on your profile (<span id="blurb-count">${blurb.length}</span>/${settings.maxBlurb})</span><textarea id="blurb" rows="5" maxlength="${settings.maxBlurb}">${esc(blurb)}</textarea></label><div id="blurb-note"></div><button type="submit" class="btn btn-primary" id="save-blurb">Save</button></form><h2>Password</h2><form class="panel settings-password" id="password-form"><label class="field"><span>Current password</span><input id="password-current" type="password" autocomplete="current-password" required></label><label class="field"><span>New password (at least 8 characters, not your username)</span><input id="password-next" type="password" autocomplete="new-password" minlength="8" required></label><label class="field"><span>New password again</span><input id="password-repeat" type="password" autocomplete="new-password" minlength="8" required></label><div id="password-note"></div><button type="submit" class="btn btn-primary" id="change-password">Change password</button></form>`);
  const blurbInput=$('#blurb');blurbInput.addEventListener('input',()=>{$('#blurb-count').textContent=blurbInput.value.length;$('#blurb-note').innerHTML='';$('#save-blurb').disabled=blurbInput.value===settings.blurb;});$('#save-blurb').disabled=blurb===settings.blurb;
  $('#blurb-form').addEventListener('submit',async e=>{e.preventDefault();if(busy)return;busy=true;$('#save-blurb').disabled=true;const r=await api('/api/settings/blurb',{blurb:blurbInput.value},'PUT');busy=false;$('#save-blurb').disabled=false;if(!r.ok){$('#blurb-note').innerHTML=notice(r.data.error||'Could not save.',true);return;}settings.blurb=r.data.blurb;blurb=r.data.blurb;blurbInput.value=blurb;$('#blurb-count').textContent=blurb.length;$('#save-blurb').disabled=true;$('#blurb-note').innerHTML=notice('Saved.');});
  $('#password-form').addEventListener('submit',async e=>{e.preventDefault();if(busy)return;const current=$('#password-current').value,next=$('#password-next').value,repeat=$('#password-repeat').value;if(next!==repeat){$('#password-note').innerHTML=notice('The new passwords do not match.',true);return;}busy=true;$('#change-password').disabled=true;const r=await api('/api/settings/password',{current,next});busy=false;$('#change-password').disabled=false;if(!r.ok){$('#password-note').innerHTML=notice(r.data.error||'Could not change it.',true);return;}$('#password-form').reset();$('#password-note').innerHTML=notice('Password changed. Other devices were signed out.');});
}

async function renderAvatar(me) {
  setTitle('Character Customizer');if(!me){location.replace('/');return;}page('<p class="page-muted">Loading…</p>');
  const result=await api('/api/settings');if(!result.ok){page('<h1>Character Customizer</h1><p class="form-error">Could not load avatar settings.</p>');return;}
  const settings=result.data;let colors=[...(settings.bodyColors||[])],part=0,pickerOpen=false,tab='wardrobe',note='',noteError=false,rendering=false,busy=false;
  let avatarUrl=`/api/users/${settings.id}/avatar?t=${Date.now()}`;
  const changed=()=>colors.some((c,i)=>c!==settings.bodyColors[i]);
  function draw(){
    const parts=PART_BOXES.map((b,i)=>`<button type="button" class="avatar-part${part===i?' avatar-part-on':''}" style="left:${b.left}px;top:${b.top}px;width:${b.width}px;height:${b.height}px;background:${brickColor(colors[i]).rgb}" title="${PARTS[i]}" aria-label="Change ${PARTS[i].toLowerCase()} colour" data-part="${i}"></button>`).join('');
    let modal=pickerOpen?`<div class="avatar-modal-overlay" role="presentation" id="picker-overlay"><div class="avatar-modal" role="dialog" aria-modal="true" aria-labelledby="avatar-color-title"><div class="avatar-modal-header"><span id="avatar-color-title">Choose a Body Color</span><button type="button" class="avatar-modal-close" aria-label="Close" id="picker-close">×</button></div><div class="avatar-modal-body"><p class="avatar-modal-part">${PARTS[part]}</p><div class="avatar-palette" role="radiogroup" aria-label="${PARTS[part]} colour">${(settings.palette||[]).map(c=>`<button type="button" role="radio" aria-checked="${colors[part]===c}" title="${esc(brickColor(c).name)}" aria-label="${esc(brickColor(c).name)}" class="avatar-color${colors[part]===c?' avatar-color-on':''}" style="background:${brickColor(c).rgb}" data-color="${c}"></button>`).join('')}</div></div></div></div>`:'';
    page(`<h1>Character Customizer</h1><p class="avatar-account">Signed in as <a href="/users/${settings.id}">${esc(settings.username)}</a> · <a href="/settings">Settings</a></p><div class="avatar-layout"><div class="avatar-left"><h2>Avatar</h2><div class="avatar-thumbnail"><img id="avatar-image" src="${esc(avatarUrl)}" alt="Your avatar" width="352" height="352"></div><div class="avatar-redraw"><span>Something wrong with your Avatar?</span><br><button type="button" class="avatar-link" id="redraw-avatar">Click here to re-draw it!</button></div><h2 class="avatar-colors-title">Avatar Colors</h2><div class="avatar-mannequin"><p>Click a body part to change its color:</p><div class="avatar-mannequin-frame">${parts}</div></div><div class="avatar-actions"><button type="button" class="btn btn-primary" id="save-colors" ${busy||!changed()?'disabled':''}>Save colors</button><button type="button" class="btn btn-secondary" id="undo-colors" ${busy||!changed()?'disabled':''}>Undo</button></div><div id="avatar-note">${notice(note,noteError)}</div></div><div class="avatar-right"><div class="avatar-tabs" role="tablist" aria-label="Avatar sections"><button type="button" role="tab" aria-selected="${tab==='wardrobe'}" class="avatar-tab${tab==='wardrobe'?' avatar-tab-on':''}" data-tab="wardrobe">Wardrobe</button><button type="button" role="tab" aria-selected="${tab==='outfits'}" class="avatar-tab${tab==='outfits'?' avatar-tab-on':''}" data-tab="outfits">Outfits</button></div>${tab==='wardrobe'?'<div class="avatar-empty"><p class="avatar-empty-title">Your wardrobe is empty.</p><p>You don’t own any hats, clothing or gear yet. Items you get from the Catalog will show up here.</p><a href="/catalog" class="btn btn-secondary">Visit the Catalog</a></div>':'<div class="avatar-empty"><p class="avatar-empty-title">No outfits yet.</p><p>Outfits let you save a look and switch back to it later. They’re on the way.</p></div>'}</div></div>${modal}`);
    $$('[data-part]').forEach(el=>el.addEventListener('click',()=>{part=Number(el.dataset.part);pickerOpen=true;draw();}));
    $$('[data-color]').forEach(el=>el.addEventListener('click',()=>{colors[part]=Number(el.dataset.color);pickerOpen=false;note='';draw();}));
    $('#picker-close')?.addEventListener('click',()=>{pickerOpen=false;draw();});$('#picker-overlay')?.addEventListener('click',e=>{if(e.target.id==='picker-overlay'){pickerOpen=false;draw();}});
    $$('[data-tab]').forEach(el=>el.addEventListener('click',()=>{tab=el.dataset.tab;draw();}));
    $('#undo-colors')?.addEventListener('click',()=>{colors=[...settings.bodyColors];note='';draw();});
    $('#redraw-avatar')?.addEventListener('click',()=>{rendering=true;note='Re-drawing your avatar…';avatarUrl=`/api/users/${settings.id}/avatar?t=${Date.now()}`;draw();$('#avatar-image')?.addEventListener('load',()=>{if(rendering){rendering=false;note='Avatar updated.';draw();}},{once:true});});
    $('#save-colors')?.addEventListener('click',async()=>{if(busy||!changed())return;busy=true;note='Saving colors…';draw();const r=await api('/api/settings/body-colors',{colors},'PUT');busy=false;if(!r.ok){note=r.data.error||'Could not save.';noteError=true;draw();return;}settings.bodyColors=r.data.bodyColors;colors=[...r.data.bodyColors];avatarUrl=r.data.avatar;note='Saved. Your avatar is being drawn…';noteError=false;draw();$('#avatar-image')?.addEventListener('load',()=>{note='Saved.';draw();},{once:true});});
  }
  const keyHandler=e=>{if(e.key==='Escape'&&pickerOpen){pickerOpen=false;draw();}};document.addEventListener('keydown',keyHandler);draw();
}

async function renderUserProfile(me) {
  const id=decodeURIComponent(location.pathname.split('/').filter(Boolean).pop()||'');setTitle('Profile');page('<p class="page-muted">Loading…</p>');
  const result=await api(`/api/users/${encodeURIComponent(id)}`);if(!result.ok){page('<h1>Player not found</h1><a href="/home">Back home</a>');return;}
  const profile=result.data;
  const [friendsR,gamesR,requestsR]=await Promise.all([
    api(`/api/users/${profile.id}/friends`),api(`/api/users/${profile.id}/games`),profile.friendship==='self'?api('/api/friends/requests'):Promise.resolve({ok:true,data:[]})
  ]);
  const friends=friendsR.ok?friendsR.data:[],games=gamesR.ok?gamesR.data:[],requests=requestsR.ok?requestsR.data:[];
  const render=()=>{
    const status=profile.playing?`Playing <a href="/games/${profile.playing.placeId}">${esc(profile.playing.name)}</a>`:profile.online?'Online':`Last online ${esc(lastSeen(profile.lastOnline))}`;
    let actions='';
    if(profile.friendship==='self')actions='<a href="/settings" class="btn btn-secondary">Edit profile</a><a href="/avatar" class="btn btn-secondary">Edit avatar</a>';
    else if(profile.friendship==='friends')actions='<button type="button" class="btn btn-secondary" id="friend-remove">Unfriend</button>';
    else if(profile.friendship==='sent')actions='<button type="button" class="btn btn-secondary" id="friend-remove">Cancel request</button>';
    else if(profile.friendship==='received')actions='<button type="button" class="btn btn-primary" id="friend-accept">Accept friend request</button><button type="button" class="btn btn-secondary" id="friend-decline">Decline</button>';
    else if(profile.friendship==='none')actions='<button type="button" class="btn btn-primary" id="friend-add">Add friend</button><div id="friend-note"></div>';
    else actions=`<p class="page-muted">Log in to add ${esc(profile.username)} as a friend.</p>`;
    page(`<div class="profile-header panel"><img src="${esc(profile.avatar)}" alt="${esc(profile.username)}'s avatar" class="profile-avatar" width="420" height="420"><div class="profile-side"><h1>${esc(profile.username)}${profile.isAdmin?'<span class="profile-badge">Admin</span>':''}</h1><p class="profile-status${profile.online?' profile-status-online':''}">${status}</p><div class="game-stats profile-stats"><div><div class="game-stat-value">${number(profile.friendCount)}</div><div class="game-stat-label">Friends</div></div><div><div class="game-stat-value">${esc(plays(profile.placeVisits))}</div><div class="game-stat-label">Place visits</div></div><div><div class="game-stat-value">${esc(joined(profile.createdAt))}</div><div class="game-stat-label">Joined</div></div></div><div class="profile-actions">${actions}</div></div></div><h2>About</h2><div class="panel"><p style="white-space:pre-wrap;margin:0">${esc(profile.blurb||(profile.friendship==='self'?'Nothing here yet. Write something in Settings.':'Nothing here yet.'))}</p></div>${requests.length?`<h2>Friend requests (${requests.length})</h2><div class="panel"><div class="friend-row">${requests.map(playerTile).join('')}</div></div>`:''}<h2>Friends (${friends.length})</h2><div class="panel">${friends.length?`<div class="friend-row">${friends.map(playerTile).join('')}</div>`:'<div class="game-empty">No friends yet.</div>'}</div><h2>Games</h2>${gameRow(games,`${profile.username} has not made any games yet.`)}`);
    const friendAction=async method=>{const r=await api(`/api/users/${profile.id}/friend`,method==='POST'?{}:undefined,method);if(!r.ok){$('#friend-note').innerHTML=notice(r.data.error||'That did not work.',true);return;}location.reload();};
    $('#friend-add')?.addEventListener('click',()=>friendAction('POST'));$('#friend-accept')?.addEventListener('click',()=>friendAction('POST'));$('#friend-remove')?.addEventListener('click',()=>friendAction('DELETE'));$('#friend-decline')?.addEventListener('click',()=>friendAction('DELETE'));
  };
  render();
}

const DEV_TABS=[['creations','My Creations'],['group','Group Creations'],['library','Library'],['devex','Developer Exchange']];
const DEV_CATS=[['places','Places'],['models','Models'],['decals','Decals'],['audio','Audio'],['animations','Animations'],['meshes','Meshes']];
async function renderDevelop(me) {
  setTitle('Develop');let tab='creations',category='places',myGames=null,libraryGames=null,query='',applied='',createOpen=false,name='',description='',error='',created=null,busy=false;
  if(me){const r=await api(`/games/list-users-games-json?userid=${me.id}&startIndex=0&pageSize=50`);myGames=r.ok?(r.data.Games||[]).map(g=>({PlaceID:g.PlaceID,Name:g.Name,Description:g.Description||'',CreatorName:g.CreatorName,Visits:g.Visits,PlayerCount:g.PlayerCount})):[];}
  async function loadLibrary(){if(tab!=='library'||category!=='places')return;const params=new URLSearchParams({sortFilter:'popular',StartRows:'0',MaxRows:'50',keyword:applied});const r=await api(`/games/list-json?${params.toString()}`);libraryGames=r.ok?r.data.map(g=>({PlaceID:g.PlaceID,Name:g.Name,Description:'',CreatorName:g.CreatorName,Visits:g.Plays,PlayerCount:g.PlayerCount})):[];}
  function shown(){if(tab==='library')return libraryGames;if(!myGames)return null;const q=applied.trim().toLowerCase();return q?myGames.filter(g=>g.Name.toLowerCase().includes(q)||g.Description.toLowerCase().includes(q)):myGames;}
  function placeList(games,empty){if(games===null)return '<div class="develop-loading">Loading…</div>';if(!games.length)return `<p class="develop-empty">${esc(empty)}</p>`;return `<div class="develop-items">${games.map(g=>`<div><table class="develop-item"><tbody><tr><td class="develop-item-image"><a href="/games/${g.PlaceID}" class="develop-image" aria-hidden="true"></a></td><td class="develop-item-name"><a class="develop-item-title" href="/games/${g.PlaceID}">${esc(g.Name)}</a><div class="develop-item-details"><span><span class="develop-label">By:</span>${esc(g.CreatorName||'Unknown')}</span><span><span class="develop-label">Visits:</span>${number(g.Visits)}</span></div></td><td class="develop-item-stats"><div class="develop-stat">Total Visitors:<span>${number(g.Visits)}</span></div><div class="develop-stat">Playing now:<span>${number(g.PlayerCount)}</span></div></td><td class="develop-item-action"><a class="develop-button" href="/games/${g.PlaceID}">Play</a></td></tr></tbody></table><div class="develop-separator"></div></div>`).join('')}</div>`;}
  function render(){
    const shownGames=shown(),isPlaces=category==='places',signedOut=!me&&tab!=='library';
    const emptyMine=isPlaces?"You haven't created any places yet.":`You haven't created any ${category} yet. Uploading ${category} isn't available on this site yet.`;
    const emptyLibrary=isPlaces?'No places were found.':`The ${category} library isn't available on this site yet.`;
    const aside=tab==='library'?plural(shownGames?.length??0,'place'):`${plural(shownGames?.length??0,'active slot')} used`;
    const tabs=DEV_TABS.map(([key,label])=>`<button type="button" role="tab" aria-selected="${tab===key}" class="develop-tab${tab===key?' develop-tab-active':''}" data-devtab="${key}">${label}</button>`).join('');
    let body='';
    if(signedOut)body='<div class="develop-signin"><div class="develop-signin-mark">O</div><h2>Sign in to develop</h2><p>You need an Optum account to create places and see your creations. Use the Log In button at the top of the page.</p></div>';
    else if(tab==='devex')body=`<div class="develop-devex"><div class="develop-section-header"><div class="develop-title"><h2 class="develop-header-text">Developer Exchange</h2><span class="develop-aside">Cash out the Robux you earn</span></div></div><div class="develop-columns"><div class="develop-devex-main"><h2 class="develop-items-header">Turn Robux into real money.</h2><p>The Developer Exchange lets eligible creators cash out Robux earned from their games and items. Build an audience, meet the requirements, and request a payout through the Developer Exchange program.</p><h3>Eligibility</h3><ul><li>Be at least 13 years old.</li><li>Have a verified email address.</li><li>Have a Roblox Premium membership.</li><li>Meet the minimum Robux balance for the current period.</li><li>Follow the Developer Exchange terms.</li></ul><h3>How it works</h3><ol><li>Earn Robux from your creations.</li><li>Check that your account meets the requirements.</li><li>Submit a cash out request when the program is available.</li><li>Receive your payout through the approved payment method.</li></ol><p class="develop-devex-note">Developer Exchange availability and rates are controlled by the site operator. Check the help article for the current program details.</p></div><div class="develop-devex-side"><div class="develop-side-box"><h3>Ready to cash out?</h3><p>Read the official Developer Exchange requirements before submitting a request.</p><a class="develop-button develop-button-primary" href="https://en.help.roblox.com/hc/en-us/articles/203314100" target="_blank" rel="noopener noreferrer">Learn about DevEx</a></div></div></div></div>`;
    else body=`<div class="develop-build"><nav class="develop-sidebar" aria-label="Categories">${DEV_CATS.map(([key,label])=>`<button type="button" class="develop-category${category===key?' develop-category-selected':''}" data-devcat="${key}" ${category===key?'aria-current="page"':''}>${label}</button>`).join('')}</nav><div class="develop-content">${tab==='group'?'<div class="develop-section-header"><div class="develop-title"><h2 class="develop-header-text">Group Creations</h2><span class="develop-aside">Group items will appear here</span></div></div><p class="develop-empty">Group creations aren’t available on this site yet.</p>':isPlaces?`${tab==='creations'?'<button type="button" class="develop-button develop-button-primary develop-create-new" id="open-create">Create New Place</button>':''}${created?`<div class="develop-notice"><span>“${esc(created.name)}” was created.</span><a href="/games/${created.id}">Open place</a></div>`:''}<div class="develop-section-header"><div class="develop-title"><h2 class="develop-header-text">Places</h2><span class="develop-aside">${esc(aside)}</span></div></div>${createOpen?`<div class="develop-create-panel"><form id="create-place">${error?`<div class="develop-status-error">${esc(error)}</div>`:''}<div class="develop-field"><span>Place Name:</span><input id="place-name" maxlength="50" value="${esc(name)}" required></div><div class="develop-field develop-field-top"><span>Description:</span><textarea id="place-description" rows="2" maxlength="1000">${esc(description)}</textarea></div><div class="develop-create-actions"><button type="submit" class="develop-button develop-button-primary" id="create-submit" ${busy||!name.trim()?'disabled':''}>Create Place</button><button type="button" class="develop-cancel" id="cancel-create">Cancel</button></div></form></div>`:''}<form class="develop-search-row" id="develop-search"><input type="text" class="develop-search" id="develop-query" value="${esc(query)}" placeholder="${tab==='library'?'Search the library':'Search your places'}"><button type="submit" class="develop-button develop-button-primary">Search</button>${applied?'<button type="button" class="develop-search-clear" id="clear-search">Clear</button>':''}</form>${placeList(shownGames,tab==='library'?emptyLibrary:emptyMine)}`:`<div class="develop-section-header"><div class="develop-title"><h2 class="develop-header-text">${esc(DEV_CATS.find(c=>c[0]===category)?.[1]||category)}</h2><span class="develop-aside">${tab==='library'?plural(0,'item'):`${plural(0,'active slot')} used`}</span></div></div><p class="develop-empty">${esc(tab==='library'?emptyLibrary:emptyMine)}</p>`}</div></div>`;
    page(`<div class="develop-tabs" role="tablist" aria-label="Develop">${tabs}</div><div class="develop-panel" role="tabpanel">${body}</div>`,'develop-page');
    $$('[data-devtab]').forEach(el=>el.addEventListener('click',async()=>{tab=el.dataset.devtab;query='';applied='';created=null;libraryGames=null;if(tab==='library')await loadLibrary();render();}));
    $$('[data-devcat]').forEach(el=>el.addEventListener('click',()=>{category=el.dataset.devcat;query='';applied='';libraryGames=null;render();if(tab==='library'&&category==='places')loadLibrary().then(render);}));
    $('#open-create')?.addEventListener('click',()=>{createOpen=true;error='';render();});
    $('#cancel-create')?.addEventListener('click',()=>{createOpen=false;error='';render();});
    $('#place-name')?.addEventListener('input',e=>{name=e.target.value;const submit=$('#create-submit');if(submit)submit.disabled=!name.trim();});
    $('#place-description')?.addEventListener('input',e=>{description=e.target.value;});
    $('#develop-query')?.addEventListener('input',e=>{query=e.target.value;});
    $('#develop-search')?.addEventListener('submit',e=>{e.preventDefault();query=$('#develop-query').value;applied=query.trim();render();});
    $('#clear-search')?.addEventListener('click',async()=>{query='';applied='';if(tab==='library')await loadLibrary();render();});
    $('#create-place')?.addEventListener('submit',async e=>{e.preventDefault();if(busy)return;name=$('#place-name').value;description=$('#place-description').value;if(!name.trim())return;busy=true;error='';const r=await api('/api/games',{name,description});busy=false;if(!r.ok){error=r.data.error||'The place could not be made.';render();return;}created={id:r.data.id,name:r.data.name};name='';description='';createOpen=false;const mine=await api(`/games/list-users-games-json?userid=${me.id}&startIndex=0&pageSize=50`);myGames=mine.ok?(mine.data.Games||[]).map(g=>({PlaceID:g.PlaceID,Name:g.Name,Description:g.Description||'',CreatorName:g.CreatorName,Visits:g.Visits,PlayerCount:g.PlayerCount})):[];render();});
  }
  if(tab==='library')await loadLibrary();render();
}

function renderCatalog(){setTitle('Catalog');page('<h1>Catalog</h1><div class="panel"><p>Nothing is for sale yet. Hats, gear and clothing are on the way.</p></div>');}
function renderNotFound(){setTitle('Page Not Found');document.title='ROBLOX — Page Not Found';root.innerHTML=`<div class="request-error-page-content"><div class="default-error-page"><div class="message-container"><h3 class="error-title">Page cannot be found or no longer exists</h3><h4 class="error-message">404 <span>|</span> Page Not found</h4></div><img src="/error.png" class="error-image" alt="" onerror="this.style.display='none'"><div class="action-buttons"><a class="btn-primary-md btn-fixed-width" title="Go to Previous Page" href="#" id="back-button">Back</a><a class="btn-control-md btn-fixed-width" title="Return Home" href="/">Home</a></div></div></div>`;$('#back-button')?.addEventListener('click',e=>{e.preventDefault();history.back();});}

(async function start(){
  const path=location.pathname.replace(/\/+$/,'')||'/';
  const meResult=await api('/api/auth/me');
  const me=meResult.ok?meResult.data:null;
  renderTopbar(me);
  if(path==='/') { if(me){location.replace('/home');return;} renderAuth(); return; }
  if(path==='/home')return renderHome(me);
  if(path==='/games')return renderGames();
  if(/^\/games\/[^/]+$/.test(path))return renderGameDetail(me);
  if(path==='/catalog')return renderCatalog();
  if(path==='/develop')return renderDevelop(me);
  if(path==='/download')return renderDownload();
  if(path==='/settings')return renderSettings(me);
  if(path==='/avatar')return renderAvatar(me);
  if(/^\/users\/[^/]+$/.test(path))return renderUserProfile(me);
  renderNotFound();
})();
