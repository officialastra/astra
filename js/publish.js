boot(async () => {
  const c = check(await db.from("web_controls").select("*").single()),
    limit = check(
      await db
        .from("web_limits")
        .select("reason")
        .eq("user_id", user.id)
        .maybeSingle(),
    ),
    p = check(
      await db
        .from("profiles")
        .select("username")
        .eq("user_id", user.id)
        .maybeSingle(),
    );
  page(
    "Publish a game or mod",
    '<p>Submit a project page for staff review. Approved listings appear in the member catalogue. Files stay on your host.</p><a class="text" href="guidelines/">Publishing guidelines ↗</a><div class="desk"><article class="panel" id="entry"></article><article id="mine"></article></div>',
  );
  let types = [c.games_open ? "Game" : "", c.mods_open ? "Mod" : ""].filter(
    Boolean,
  );
  el("entry").innerHTML = !p
    ? '<a class="text" href="account/profile/">Create a profile to publish →</a>'
    : limit
      ? "<p>Publishing paused. " +
        esc(limit.reason) +
        '</p><a href="account/settings/">Contact owner →</a>'
      : !types.length
        ? "Submissions are paused."
        : '<form><h3>New submission</h3><label>Type<select name="kind">' +
          types.map((k) => "<option>" + k + "</option>").join("") +
          '</select></label><label>Project title<input name="title" maxlength="90" required></label><label id="game">Required game<input name="game" maxlength="90"></label><label>Version<input name="version" required maxlength="32"></label><label>HTTPS project page<input name="url" type="url" placeholder="https://…" maxlength="500" required></label><label>Description<textarea name="description" required minlength="15" maxlength="1500" rows="6"></textarea></label><label class="tick"><input type="checkbox" required> I have distribution rights and agree to the guidelines and terms.</label><button>Submit for review</button><output role="status"></output></form>';
  const form = el("entry").querySelector("form");
  function sync() {
    let mod = form.elements.kind.value === "Mod";
    el("game").hidden = !mod;
    form.elements.game.required = mod;
    if (!mod) form.elements.game.value = "";
  }
  async function load() {
    const items = check(
      await db
        .from("web_posts")
        .select("*,profiles(username)")
        .eq("author", user.id)
        .order("created_at", { ascending: false }),
    );
    el("mine").innerHTML =
      "<h3>My submissions</h3>" +
      (items
        .map(
          (x, i) =>
            listing(x) +
            (["Pending", "Published"].includes(x.state)
              ? '<button class="alt" data-withdraw="' +
                i +
                '">Withdraw</button>'
              : form && types.includes(x.kind)
                ? '<button class="alt" data-revise="' + i + '">Revise</button>'
                : ""),
        )
        .join("") || "<p>No submissions yet.</p>");
    el("mine").onclick = async (e) => {
      let d = e.target.dataset;
      try {
        if (d.withdraw && (await setPost(items[d.withdraw].id, "Withdrawn")))
          await load();
        if (d.revise) {
          for (const k of [
            "kind",
            "title",
            "game",
            "version",
            "url",
            "description",
          ])
            form.elements[k].value = items[d.revise][k];
          sync();
          form.scrollIntoView();
        }
      } catch (err) {
        alert(err.message);
      }
    };
  }
  if (form) {
    form.elements.kind.onchange = sync;
    sync();
    submit(form, async (f, o) => {
      if (new URL(f.get("url")).protocol !== "https:")
        throw Error("Use an HTTPS project link.");
      check(
        await db
          .from("web_posts")
          .insert({ ...Object.fromEntries(f), accepted: true }),
      );
      form.reset();
      sync();
      o.textContent = isTest
        ? "Saved in this test tab."
        : "Submitted for review.";
      await load();
    });
  }
  await load();
});
