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
