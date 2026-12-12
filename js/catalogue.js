async function catalogue(tab, id) {
  let title = { games: "Games", mods: "Mods", library: "My library" }[tab];
  page(
    title,
    '<input type="search" aria-label="Search" placeholder="Search ' +
      title.toLowerCase() +
      '"><div class="list">Loading…</div>',
  );
  let list = main.querySelector(".list"),
    q = main.querySelector("input");
  let items = check(
    await db
      .from(tab)
      .select(
        tab === "library"
          ? "source,games(title)"
          : tab === "mods"
            ? "*,games(title)"
            : "*",
      ),
  );
  if (tab === "library" && !isTest) {
    purchasePanel(q);
    q.insertAdjacentHTML("beforebegin",'<p><a class="btn alt" href="astra://library">Open Astra Launcher ↗</a></p>');
    const desktop = await db.from("astra_desktop_games").select("id,title,source").order("title");
    if(desktop.error) q.insertAdjacentHTML("beforebegin","<p>Desktop games could not be loaded.</p>");
    else items = [...desktop.data.map(g=>({...g,desktop:true})), ...items];
  }
  if (tab !== "library") {
    const posts = check(
      await db
        .from("web_posts")
        .select("*,profiles(username)")
        .eq("kind", tab === "games" ? "Game" : "Mod")
        .eq("state", "Published")
        .order("created_at", { ascending: false }),
    );
    items = [...posts, ...items];
    q.insertAdjacentHTML(
      "beforebegin",
      '<p><a class="text" href="publish/">Submit a game or mod →</a></p>',
    );
  }
  if (id !== serial) return;
  q.oninput = () => {
    list.innerHTML =
      items
        .filter((i) =>
          [i.title, i.game, i.games?.title, i.description]
            .join(" ")
            .toLowerCase()
            .includes(q.value.toLowerCase()),
        )
        .map((i) =>
          i.kind
            ? listing(i)
            : '<article class="panel"><h3>' +
              esc(i.title || i.games?.title) +
              "</h3>" +
              esc(i.description || "") +
              "<p>" +
              esc(
                i.source ||
                  (i.version ? i.games?.title + " · " + i.version : ""),
              ) +
              "</p>" + (i.desktop && /^[a-f0-9-]{36}$/.test(i.id)
                ? '<a class="btn alt" href="astra://play/'+i.id+'">Play in Astra ↗</a>' : '') + "</article>",
        )
        .join("") ||
      "<p>" +
        (items.length
          ? "No matches."
          : tab === "library"
            ? "Your library is empty. Games added through Astra will appear here."
            : "No " + tab + " published yet.") +
        "</p>";
  };
  q.oninput();
}
boot(() => catalogue(document.body.dataset.page, 1));

function purchasePanel(search) {
  const panel = document.createElement('details');
  panel.className = 'panel';
  panel.innerHTML = `<summary style="cursor:pointer"><strong>Purchases &amp; redeem a code</strong></summary>
    <div class="form"><div data-orders role="status"></div>
    <form><label>Single-use code<input required maxlength="48" autocomplete="off" spellcheck="false" placeholder="Paste your Astra code"></label>
    <button>Redeem game</button><output role="status"></output></form></div>`;
  search.before(panel);
  const orders = panel.querySelector('[data-orders]'), form = panel.querySelector('form');
  const input = form.querySelector('input'), output = form.querySelector('output');
  let version = 0;
  function clear() {
    version++;
    orders.replaceChildren();
    input.value = '';
    output.textContent = '';
  }
  window.addEventListener('pagehide', () => { panel.open=false; clear(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) orders.querySelectorAll('[data-hide]').forEach(b=>b.click());
  });
  panel.ontoggle = async () => {
    clear();
    if (!panel.open) return;
    const current = version;
    orders.textContent = 'Checking purchases…';
    try {
      const rows = check(await db.rpc('astra_receipts'));
      if(current!==version) return;
      orders.textContent = rows.length ? 'Keep your code private. It works once on this account.' : 'No purchases waiting for redemption.';
      for(const row of rows) {
        const item = document.createElement('article');
        item.className = 'panel';
        item.innerHTML = '<h3></h3><p><code style="overflow-wrap:anywhere"></code></p><button class="alt"></button> <button>Copy code</button><output role="status"></output>';
        item.querySelector('h3').textContent = row.title;
        const [show,copy] = item.querySelectorAll('button');
        const code = item.querySelector('code'), msg = item.querySelector('output');
        let timer;
        function mask() {
          clearTimeout(timer);
          delete show.dataset.hide;
          code.textContent = '•••• •••• •••• •••• •••• •••• •••• ••••';
          show.textContent = 'Reveal code';
          copy.hidden = true;
          msg.textContent = '';
        }
        mask();
        show.onclick = async () => {
          if(show.hasAttribute('data-hide')) return mask();
          show.disabled = true;
          try {
            const value = check(await db.rpc('astra_reveal',{receipt:row.receipt}));
            if(current!==version || document.hidden) return;
            if(!value) { msg.textContent = 'Code unavailable. Reopen Purchases to refresh.'; return; }
            code.textContent = value.match(/.{4}/g).join('-');
            show.dataset.hide = '';
            show.textContent = 'Hide code';
            copy.hidden = false;
            timer = setTimeout(mask,30000);
          } catch { msg.textContent = 'Unable to reveal code. Try again.'; }
          finally { show.disabled = false; }
        };
        copy.onclick = async () => {
          try { await navigator.clipboard.writeText(code.textContent);msg.textContent='Copied.'; }
          catch { msg.textContent='Select the code and copy it manually.'; }
        };
        orders.append(item);
      }
    } catch { if(current===version) orders.textContent='Could not load purchases. Reopen this section to retry.'; }
  };
  form.onsubmit = async e => {
    e.preventDefault();
    const code=input.value.replace(/[\s-]/g,'');
    if(!/^[a-f0-9]{32}$/i.test(code)) {output.textContent='Enter all 32 characters.';return;}
    const b=form.querySelector('button');
    b.disabled=true;output.textContent='Checking code…';
    try {
      if(check(await db.rpc('astra_redeem',{code}))) {
        clear(); location.reload();
      } else output.textContent='Code invalid, already used or for another account.';
    } catch {output.textContent='Could not confirm redemption. Refresh your library before retrying.';}
    finally {b.disabled=false;}
  };
}
