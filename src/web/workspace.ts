export function contentOpsWorkspace(): string {
  return String.raw`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>ContentOps Workspace</title>
  <style>
    :root { color-scheme: dark; --bg:#07111f; --panel:#0d1b2d; --panel2:#11243a; --text:#edf7ff; --muted:#9db0c7; --line:#203b58; --cyan:#5be7ff; --blue:#7aa2ff; --green:#77e6aa; --danger:#ff8f9b; }
    * { box-sizing:border-box; }
    body { margin:0; font:15px/1.5 Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background:radial-gradient(circle at 20% 0%, #12315a 0, transparent 34rem), var(--bg); color:var(--text); }
    button,input,textarea,select { font:inherit; }
    .shell { max-width:1420px; margin:0 auto; padding:32px 24px 80px; }
    header { display:flex; justify-content:space-between; gap:24px; align-items:flex-start; margin-bottom:28px; }
    .eyebrow { color:var(--cyan); text-transform:uppercase; letter-spacing:.16em; font-weight:800; font-size:12px; }
    h1 { font-size:clamp(34px,5vw,64px); line-height:1; margin:8px 0 14px; max-width:850px; }
    header p { color:var(--muted); font-size:18px; max-width:760px; margin:0; }
    .status { border:1px solid var(--line); background:rgba(13,27,45,.8); border-radius:999px; padding:8px 13px; white-space:nowrap; color:var(--green); }
    .flow { display:grid; grid-template-columns:repeat(5,1fr); gap:8px; margin:24px 0; }
    .flow span { padding:10px 12px; text-align:center; border:1px solid var(--line); background:rgba(13,27,45,.7); border-radius:12px; color:var(--muted); }
    .flow span.active { border-color:var(--cyan); color:var(--text); box-shadow:0 0 0 1px rgba(91,231,255,.15) inset; }
    .grid { display:grid; grid-template-columns:minmax(320px, .8fr) minmax(480px, 1.4fr); gap:20px; align-items:start; }
    .panel { background:linear-gradient(180deg,rgba(17,36,58,.96),rgba(10,25,42,.96)); border:1px solid var(--line); border-radius:20px; padding:22px; box-shadow:0 18px 60px rgba(0,0,0,.24); }
    .panel + .panel { margin-top:18px; }
    h2 { margin:0 0 6px; font-size:22px; }
    h3 { margin:24px 0 8px; }
    .hint,.meta { color:var(--muted); }
    .fields { display:grid; gap:14px; margin-top:18px; }
    .two { display:grid; grid-template-columns:1fr 1fr; gap:12px; }
    label { display:grid; gap:6px; color:var(--muted); font-weight:650; }
    input,textarea,select { width:100%; border:1px solid var(--line); background:#071524; color:var(--text); border-radius:10px; padding:11px 12px; outline:none; }
    input:focus,textarea:focus,select:focus { border-color:var(--cyan); box-shadow:0 0 0 3px rgba(91,231,255,.1); }
    textarea { min-height:88px; resize:vertical; }
    .actions { display:flex; gap:10px; flex-wrap:wrap; margin-top:18px; }
    button { border:1px solid var(--line); border-radius:10px; padding:11px 15px; color:var(--text); background:#132b46; cursor:pointer; font-weight:800; }
    button.primary { color:#04111f; border-color:var(--cyan); background:linear-gradient(135deg,var(--cyan),var(--blue)); }
    button.publish { background:var(--green); color:#062017; border-color:var(--green); }
    button:disabled { opacity:.4; cursor:not-allowed; }
    .notice { margin-top:14px; border-left:3px solid var(--cyan); padding:10px 12px; background:rgba(91,231,255,.07); color:var(--muted); }
    .error { border-left-color:var(--danger); color:#ffd2d7; }
    .empty { min-height:520px; display:grid; place-items:center; text-align:center; color:var(--muted); border:1px dashed var(--line); border-radius:14px; padding:40px; }
    .result-head { display:flex; align-items:flex-start; justify-content:space-between; gap:20px; padding-bottom:16px; border-bottom:1px solid var(--line); }
    .badge { display:inline-flex; padding:5px 9px; border-radius:999px; background:rgba(119,230,170,.1); color:var(--green); border:1px solid rgba(119,230,170,.25); font-size:12px; font-weight:800; }
    .article-preview { background:#f7fbff; color:#152236; border-radius:14px; padding:26px; margin-top:18px; }
    .article-preview h2,.article-preview h3 { color:#0a2b4d; }
    .article-preview .meta { color:#58708b; }
    .takeaways { background:#e9f5ff; border-radius:10px; padding:14px 18px; }
    .linkedin { border:1px solid #d5dce5; background:white; color:#1b1f23; border-radius:14px; padding:18px; max-width:680px; margin:18px auto 0; }
    .li-head { display:flex; gap:10px; align-items:center; margin-bottom:14px; }
    .avatar { width:44px; height:44px; border-radius:50%; display:grid; place-items:center; background:#0a66c2; color:white; font-weight:900; }
    .commentary { white-space:pre-wrap; }
    .hashtags { color:#0a66c2; margin-top:12px; }
    .visual { display:grid; grid-template-columns:1fr 1fr; gap:14px; margin-top:18px; }
    .visual > div { background:#0a1a2c; border:1px solid var(--line); border-radius:12px; padding:16px; }
    .calendar { margin-top:20px; }
    .calendar-head { display:flex; justify-content:space-between; gap:20px; align-items:center; }
    .calendar-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(280px,1fr)); gap:14px; margin-top:18px; }
    .campaign-card { background:#091a2c; border:1px solid var(--line); border-radius:14px; padding:16px; }
    .campaign-card h3 { margin:8px 0; }
    .campaign-card a { color:var(--cyan); }
    .signals { display:flex; flex-wrap:wrap; gap:7px; margin:12px 0; }
    .signal { background:#132b46; border-radius:999px; padding:5px 9px; color:var(--muted); font-size:12px; }
    code { color:var(--cyan); overflow-wrap:anywhere; }
    footer { color:var(--muted); text-align:center; margin-top:30px; }
    @media (max-width:980px) { .grid{grid-template-columns:1fr}.flow{grid-template-columns:1fr 1fr}.visual{grid-template-columns:1fr}header{display:block}.status{display:inline-block;margin-top:16px} }
    @media (max-width:560px) { .two,.flow{grid-template-columns:1fr}.shell{padding:20px 14px 60px}.panel{padding:16px} }
  </style>
</head>
<body>
  <main class="shell">
    <header>
      <div>
        <div class="eyebrow">Open-source ContentOps</div>
        <h1>One brief. One approval. A complete campaign pack.</h1>
        <p>Turn company context and a topic into a reviewable article, LinkedIn post, visual brief, sources, and a protected publication action.</p>
      </div>
      <div class="status" id="connectionStatus">● Connection not checked</div>
    </header>
    <div class="flow" aria-label="Campaign workflow">
      <span class="active">1. Context</span><span class="active">2. Generate</span><span>3. Review</span><span>4. Approve</span><span>5. Publish</span>
    </div>
    <div class="grid">
      <section>
        <div class="panel">
          <h2>Connection</h2>
          <p class="hint">The key stays in this browser session and is sent only to this self-hosted service.</p>
          <div class="fields">
            <label>Publisher API key<input id="apiKey" type="password" autocomplete="off" placeholder="Required for API calls"></label>
            <button id="checkConnection">Check LinkedIn connection</button>
          </div>
        </div>
        <div class="panel">
          <h2>Brand context</h2>
          <p class="hint">Saved locally in your browser. This context travels with every campaign request.</p>
          <div class="fields">
            <label>Brand name<input id="brandName" value="SDNiX"></label>
            <label>Website<input id="brandWebsite" type="url" placeholder="https://example.com"></label>
            <label>Description<textarea id="brandDescription" placeholder="What the company does and what makes it useful"></textarea></label>
            <label>Audience<input id="brandAudience" placeholder="Engineering leaders, business owners"></label>
            <label>Services<input id="brandServices" placeholder="AI integration, cloud platforms"></label>
            <label>Tone<input id="brandTone" value="practical, credible, concise"></label>
            <label>Default CTA<input id="brandCta" placeholder="Read the guide or contact us"></label>
            <label>Prohibited claims<textarea id="brandProhibited" placeholder="Claims that must never be invented"></textarea></label>
          </div>
        </div>
        <div class="panel">
          <h2>Campaign brief</h2>
          <div class="fields">
            <label>Topic<textarea id="topic" placeholder="What should this campaign explain or announce?"></textarea></label>
            <label>Source URL<input id="sourceUrl" type="url" placeholder="https://github.com/... or a product page"></label>
            <label>Source notes<textarea id="sourceNotes" placeholder="Facts, constraints, release notes, or evidence"></textarea></label>
            <div class="two">
              <label>Language<select id="language"><option value="bg">Bulgarian</option><option value="en">English</option></select></label>
              <label>Objective<select id="objective"><option value="launch">Launch</option><option value="educate">Educate</option><option value="thought_leadership">Thought leadership</option><option value="event">Event</option><option value="case_study">Case study</option></select></label>
            </div>
            <label>Planned date and time<input id="plannedAt" type="datetime-local"></label>
            <label>Audience override<input id="campaignAudience" placeholder="Optional"></label>
            <label>CTA override<input id="campaignCta" placeholder="Optional"></label>
          </div>
          <div class="actions"><button class="primary" id="generate">Generate campaign pack</button></div>
          <div id="message" class="notice" hidden></div>
        </div>
      </section>
      <section class="panel">
        <div id="empty" class="empty"><div><h2>Your campaign pack will appear here</h2><p>Article, LinkedIn copy, visual direction, sources, and approval controls stay together.</p></div></div>
        <div id="result" hidden>
          <div class="result-head"><div><span class="badge" id="generatorBadge"></span><h2 id="campaignTitle"></h2><div class="meta" id="campaignMeta"></div></div><code id="campaignFingerprint"></code></div>
          <div class="article-preview">
            <div class="meta">Website article preview</div>
            <h2 id="articleTitle"></h2><p id="articleDescription" class="meta"></p><p id="articleIntro"></p>
            <div class="takeaways"><strong>Key takeaways</strong><ul id="takeaways"></ul></div>
            <div id="articleSections"></div>
          </div>
          <div class="linkedin">
            <div class="li-head"><div class="avatar" id="brandInitial">S</div><div><strong id="liBrand"></strong><div class="meta">LinkedIn preview · Public</div></div></div>
            <div id="liCommentary" class="commentary"></div><div id="liHashtags" class="hashtags"></div>
          </div>
          <div class="visual"><div><div class="meta">Visual headline</div><h3 id="visualHeadline"></h3><p id="visualConcept"></p></div><div><div class="meta">Alt text</div><p id="visualAlt"></p><div class="meta">Sources</div><ul id="sources"></ul></div></div>
          <div class="actions">
            <button id="previewSite">Approve website article</button>
            <button id="publishSite" disabled>Publish website article</button>
            <button id="previewLinkedIn">Create exact LinkedIn preview</button>
            <button class="publish" id="publishLinkedIn" disabled>Publish approved LinkedIn post</button>
          </div>
          <div id="approval" class="notice" hidden></div>
        </div>
      </section>
    </div>
    <section class="panel calendar">
      <div class="calendar-head"><div><div class="eyebrow">Learning loop</div><h2>Campaign calendar & performance</h2><p class="hint">Planned work, publication state, LinkedIn snapshots, and next-step recommendations.</p></div><button id="refreshCalendar">Refresh calendar</button></div>
      <div id="calendarMessage" class="notice" hidden></div>
      <div id="calendar" class="calendar-grid"></div>
    </section>
    <footer>Self-hosted. Approval-gated. Duplicate-safe.</footer>
  </main>
  <script>
    (function () {
      var apiBase = window.location.pathname.replace(/\/workspace\/?$/, '');
      var pack = null;
      var linkedinFingerprint = null;
      var siteFingerprint = null;
      var siteUrl = null;
      var $ = function (id) { return document.getElementById(id); };
      var values = function (id) { return $(id).value.split(',').map(function (v) { return v.trim(); }).filter(Boolean); };
      var message = function (text, error) { $('message').hidden = !text; $('message').textContent = text || ''; $('message').className = error ? 'notice error' : 'notice'; };
      var approval = function (text, error) { $('approval').hidden = !text; $('approval').textContent = text || ''; $('approval').className = error ? 'notice error' : 'notice'; };
      var api = async function (path, init) {
        var key = $('apiKey').value.trim();
        if (!key) throw new Error('Publisher API key is required.');
        sessionStorage.setItem('contentops-api-key', key);
        var response = await fetch(apiBase + path, Object.assign({}, init || {}, { headers: Object.assign({ 'content-type':'application/json', 'x-publisher-api-key':key }, (init && init.headers) || {}) }));
        var body = await response.json().catch(function () { return {}; });
        if (!response.ok) throw new Error(body.error || ('Request failed with HTTP ' + response.status));
        return body;
      };
      var saveBrand = function () {
        var brand = { name:$('brandName').value.trim(), website:$('brandWebsite').value.trim() || undefined, description:$('brandDescription').value.trim(), audience:values('brandAudience'), services:values('brandServices'), tone:values('brandTone'), defaultCta:$('brandCta').value.trim(), prohibitedClaims:values('brandProhibited') };
        localStorage.setItem('contentops-brand', JSON.stringify(brand));
        return brand;
      };
      var addList = function (target, items) { target.textContent=''; items.forEach(function (item) { var li=document.createElement('li'); li.textContent=item; target.appendChild(li); }); };
      var render = function (result) {
        pack = result.campaign; linkedinFingerprint = null; siteFingerprint = null; siteUrl = result.websiteUrl || null; $('publishLinkedIn').disabled=true; $('publishSite').disabled=true; approval('');
        $('empty').hidden=true; $('result').hidden=false;
        $('generatorBadge').textContent=pack.generator === 'demo' ? 'DEMO GENERATOR · EDIT BEFORE USE' : 'LIVE GENERATOR';
        $('campaignTitle').textContent=pack.brief.topic; $('campaignMeta').textContent=pack.brief.language.toUpperCase() + ' · ' + pack.brief.objective + ' · ' + new Date(pack.createdAt).toLocaleString(); $('campaignFingerprint').textContent=result.campaignFingerprint.slice(0,16) + '…';
        $('articleTitle').textContent=pack.content.article.title; $('articleDescription').textContent=pack.content.article.description; $('articleIntro').textContent=pack.content.article.intro; addList($('takeaways'),pack.content.article.takeaways);
        $('articleSections').textContent=''; pack.content.article.sections.forEach(function(section){var h=document.createElement('h3');h.textContent=section.heading;var p=document.createElement('p');p.textContent=section.body;$('articleSections').append(h,p);});
        $('brandInitial').textContent=pack.brand.name.slice(0,1).toUpperCase(); $('liBrand').textContent=pack.brand.name; $('liCommentary').textContent=pack.content.linkedIn.commentary; $('liHashtags').textContent=pack.content.linkedIn.hashtags.join(' ');
        $('visualHeadline').textContent=pack.content.visual.headline; $('visualConcept').textContent=pack.content.visual.concept; $('visualAlt').textContent=pack.content.visual.altText;
        $('sources').textContent=''; pack.content.sources.forEach(function(source){var li=document.createElement('li');var a=document.createElement('a');a.href=source.url;a.target='_blank';a.rel='noreferrer';a.textContent=source.label;li.appendChild(a);$('sources').appendChild(li);});
        document.querySelectorAll('.flow span').forEach(function(node,index){node.classList.toggle('active',index<3);});
      };
      $('apiKey').value=sessionStorage.getItem('contentops-api-key') || '';
      try { var saved=JSON.parse(localStorage.getItem('contentops-brand') || 'null'); if(saved){$('brandName').value=saved.name||'';$('brandWebsite').value=saved.website||'';$('brandDescription').value=saved.description||'';$('brandAudience').value=(saved.audience||[]).join(', ');$('brandServices').value=(saved.services||[]).join(', ');$('brandTone').value=(saved.tone||[]).join(', ');$('brandCta').value=saved.defaultCta||'';$('brandProhibited').value=(saved.prohibitedClaims||[]).join(', ');}} catch (_) {}
      $('checkConnection').addEventListener('click', async function(){try{var status=await api('/connection');$('connectionStatus').textContent=status.connected?'● LinkedIn connected':'● LinkedIn not connected';$('connectionStatus').style.color=status.connected?'var(--green)':'var(--danger)';}catch(error){message(error.message,true);}});
      $('generate').addEventListener('click', async function(){message('Generating the campaign pack…');$('generate').disabled=true;try{var planned=$('plannedAt').value;var payload={brand:saveBrand(),brief:{topic:$('topic').value.trim(),sourceUrl:$('sourceUrl').value.trim()||undefined,sourceNotes:$('sourceNotes').value.trim()||undefined,language:$('language').value,objective:$('objective').value,plannedAt:planned?new Date(planned).toISOString():undefined,audience:$('campaignAudience').value.trim()||undefined,cta:$('campaignCta').value.trim()||undefined}};var result=await api('/campaigns/generate',{method:'POST',body:JSON.stringify(payload)});render(result);await refreshCalendar();message('Campaign pack generated. Review every claim before approval.');}catch(error){message(error.message,true);}finally{$('generate').disabled=false;}});
      $('previewSite').addEventListener('click',async function(){if(!pack)return;try{var result=await api('/campaigns/'+pack.id+'/site/preview',{method:'POST',body:'{}'});siteFingerprint=result.approvalFingerprint;$('publishSite').disabled=false;approval('Website article approved for review. Fingerprint: '+siteFingerprint);document.querySelectorAll('.flow span').forEach(function(node,index){node.classList.toggle('active',index<4);});}catch(error){approval(error.message,true);}});
      $('publishSite').addEventListener('click',async function(){if(!pack||!siteFingerprint)return;if(!window.confirm('Publish this exact website article now? This is an external action.'))return;try{var result=await api('/campaigns/'+pack.id+'/site/publish',{method:'POST',body:JSON.stringify({approvalFingerprint:siteFingerprint,idempotencyKey:pack.id+'-website'})});siteUrl=result.url;approval('Website article published: '+result.url);$('publishSite').disabled=true;await refreshCalendar();}catch(error){approval(error.message,true);}});
      $('previewLinkedIn').addEventListener('click', async function(){if(!pack)return;try{var articleUrl=siteUrl||pack.brief.sourceUrl;var draft={commentary:pack.content.linkedIn.commentary+'\n\n'+pack.content.linkedIn.hashtags.join(' '),article:articleUrl?{source:articleUrl,title:pack.content.article.title,description:pack.content.article.description}:undefined,disableReshare:false};var result=await api('/posts/preview',{method:'POST',body:JSON.stringify(draft)});linkedinFingerprint=result.approvalFingerprint;$('publishLinkedIn').disabled=false;approval('Exact LinkedIn preview approved for review. Fingerprint: '+linkedinFingerprint);document.querySelectorAll('.flow span').forEach(function(node,index){node.classList.toggle('active',index<4);});}catch(error){approval(error.message,true);}});
      $('publishLinkedIn').addEventListener('click', async function(){if(!pack||!linkedinFingerprint)return;if(!window.confirm('Publish this exact LinkedIn preview now? This is an external action.'))return;try{var articleUrl=siteUrl||pack.brief.sourceUrl;var draft={commentary:pack.content.linkedIn.commentary+'\n\n'+pack.content.linkedIn.hashtags.join(' '),article:articleUrl?{source:articleUrl,title:pack.content.article.title,description:pack.content.article.description}:undefined,disableReshare:false};var result=await api('/posts/publish',{method:'POST',body:JSON.stringify({campaignId:pack.id,draft:draft,approvalFingerprint:linkedinFingerprint,idempotencyKey:pack.id+'-linkedin'})});approval('Published: '+(result.postUrl||result.postUrn));$('publishLinkedIn').disabled=true;document.querySelectorAll('.flow span').forEach(function(node){node.classList.add('active');});await refreshCalendar();}catch(error){approval(error.message,true);}});
      var calendarMessage=function(text,error){$('calendarMessage').hidden=!text;$('calendarMessage').textContent=text||'';$('calendarMessage').className=error?'notice error':'notice';};
      var refreshCalendar=async function(){try{var result=await api('/campaigns');$('calendar').textContent='';if(!result.campaigns.length){calendarMessage('No campaigns yet. Generate the first campaign pack.');return;}calendarMessage('');result.campaigns.forEach(function(record){var card=document.createElement('article');card.className='campaign-card';var date=document.createElement('div');date.className='meta';date.textContent=new Date(record.campaign.brief.plannedAt||record.campaign.createdAt).toLocaleString();var badge=document.createElement('span');badge.className='badge';badge.textContent=record.status.replace('_',' ');var title=document.createElement('h3');title.textContent=record.campaign.content.article.title;card.append(date,badge,title);var links=document.createElement('p');if(record.websiteUrl){var site=document.createElement('a');site.href=record.websiteUrl;site.target='_blank';site.rel='noreferrer';site.textContent='Website article';links.append(site);}if(record.postUrl){if(links.childNodes.length)links.append(' · ');var post=document.createElement('a');post.href=record.postUrl;post.target='_blank';post.rel='noreferrer';post.textContent='LinkedIn post';links.append(post);}card.append(links);if(record.insights){var summary=document.createElement('p');summary.textContent=record.insights.summary;card.append(summary);var signals=document.createElement('div');signals.className='signals';record.insights.signals.forEach(function(item){var signal=document.createElement('span');signal.className='signal';signal.textContent=item.label+': '+item.value;signals.append(signal);});card.append(signals);var list=document.createElement('ul');record.insights.recommendations.forEach(function(item){var li=document.createElement('li');li.textContent=item;list.append(li);});card.append(list);}if(record.postUrn){var metrics=document.createElement('button');metrics.textContent='Refresh LinkedIn insights';metrics.addEventListener('click',async function(){metrics.disabled=true;try{await api('/campaigns/'+record.campaign.id+'/metrics/refresh',{method:'POST',body:'{}'});await refreshCalendar();}catch(error){calendarMessage(error.message,true);}finally{metrics.disabled=false;}});card.append(metrics);}$('calendar').append(card);});}catch(error){calendarMessage(error.message,true);}};
      $('refreshCalendar').addEventListener('click',refreshCalendar);
      if ($('apiKey').value) refreshCalendar();
    }());
  </script>
</body>
</html>`;
}
