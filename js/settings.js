boot(async () => {
  if (isTest) {
    page(
      "Test settings",
      '<p>@TEST has no email, password or sign-in sessions of its own.</p><a class="btn" href="account/profile/">Edit test profile</a>',
    );
    return;
  }
  document.querySelector("#email").textContent = user.email;
  submit(document.querySelector("form"), async (f, o) => {
    if (f.get("new") !== f.get("repeat"))
      throw Error("Passwords do not match.");
    check(
      await db.auth.signInWithPassword({
        email: user.email,
        password: f.get("current"),
      }),
    );
    check(await db.auth.updateUser({ password: f.get("new") }));
    document.querySelector("form").reset();
    o.textContent = "Password changed.";
  });
  await controls();
});
async function controls() {
  let section = main.querySelector("section");
  steamConnection(section);
  section.insertAdjacentHTML(
    "beforeend",
    '<article class="panel form"><h3>Sessions</h3><button id="logoutAll" class="alt">Sign out on all devices</button></article><article class="panel form"><h3>Private requests</h3><p>Contact the owner about your account, access to your data, deletion, an appeal or a listing. Never include passwords or keys.</p><form id="request"><textarea name="body" required maxlength="800" aria-label="Private request"></textarea><button>Send request</button><output role="status"></output></form><div id="tickets"></div></article>',
  );
  el("logoutAll").onclick = async () => {
    if (confirm("Sign out everywhere?")) {
      let r = await db.auth.signOut({ scope: "global" });
      if (r.error) alert(r.error.message);
      else go("./");
    }
  };
  async function requests() {
    const rows = check(
      await db
        .from("web_requests")
        .select("*")
        .eq("author", user.id)
        .order("created_at", { ascending: false }),
    );
    el("tickets").innerHTML = rows
      .map(
        (r) =>
          '<div class="audit"><time>' +
          dateOf(r.created_at) +
          "</time><p>" +
          esc(r.body) +
          "</p>" +
          esc(r.response || "Awaiting reply") +
          "</div>",
      )
      .join("");
  }
  submit(el("request"), async (f, o) => {
    check(await db.from("web_requests").insert({ body: f.get("body") }));
    el("request").reset();
    o.textContent = "Sent.";
    await requests();
  });
  await requests();
}

async function steamConnection(section) {
  const box=document.createElement('article');
  box.className='panel form';
  section.prepend(box);
  box.innerHTML='<h3>Connected accounts</h3><p id="steamInfo">Checking Steam…</p><button id="steamAction" disabled>Connect Steam</button><output id="steamResult" role="status"></output><p>Epic and GOG imports use local Heroic records in Astra Launcher.</p><a class="text" href="astra://account">Open Astra Launcher ↗</a>';
  const button=el('steamAction'), status=el('steamResult');
  const pending='astra.steam.'+user.id;
  async function call(body) {
    const data=check(await db.functions.invoke('astra-steam',{body}));
    if(!data || data.error) throw Error(data?.error||'Unable to link Steam.');
    return data;
  }
  try {
    const query=location.search, nonce=new URLSearchParams(query).get('steam');
    if(nonce){
      history.replaceState(null,'',location.pathname);
      if(sessionStorage.getItem(pending)===nonce){
        sessionStorage.removeItem(pending);
        try {await call({action:'finish',query});status.textContent='Steam connected.';}
        catch {status.textContent='Steam link cancelled or expired. Try again.';}
      }else status.textContent='Start the Steam connection in this browser.';
    }
    const linked=check(await db.from('astra_steam_links').select('steam_id').maybeSingle());
    el('steamInfo').textContent=linked?'Steam ID '+linked.steam_id:'Verify your Steam identity. You choose which installed games to import on your computer.';
    button.textContent=linked?'Disconnect Steam':'Connect Steam';
    button.disabled=false;
    button.onclick=async()=>{
      button.disabled=true;
      try {
        if(linked){
          check(await db.from('astra_steam_links').delete().eq('user_id',user.id));
          location.reload();return;
        }
        const result=await call({action:'begin'});
        const url=new URL(result.url);
        if(url.origin!=='https://steamcommunity.com'||url.pathname!=='/openid/login')throw Error('Unexpected provider.');
        sessionStorage.setItem(pending,result.nonce);location.assign(url.href);
      }catch(err){status.textContent=err.message;button.disabled=false;}
    };
  }catch{el('steamInfo').textContent='Steam linking is temporarily unavailable.';}
}
