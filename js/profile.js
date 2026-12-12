async function account(id) {
  page(
    "Your account",
    '<div class="row"><a href="account/library/" class="btn">My library</a><a class="btn alt" href="account/settings/">Settings</a><button class="alt" id="out">Sign out</button></div><div id="edit"><p>Loading profile…</p></div>',
  );
  if (isTest) document.querySelector("#out").textContent = "Exit test account";
  document.querySelector("#out").onclick = async () => {
    if (isTest) return exitTest();
    let r = await db.auth.signOut({ scope: "local" });
    if (r.error) alert(r.error.message);
    else go("./");
  };
  const uid = user.id,
    path = uid + "/avatar",
    bucket = db.storage.from("avatars");
  let p =
    check(
      await db.from("profiles").select("*").eq("user_id", uid).maybeSingle(),
    ) || {};
  if (id !== serial) return;
  document.querySelector("#edit").innerHTML =
    '<form class="form panel"><h3>Profile</h3><p>' +
    esc(user.email) +
    '</p><img class="avatar" hidden alt="Profile picture"><label>Profile picture · up to 2 MB<input type="file" name="avatar" accept="image/png,image/jpeg,image/webp,image/gif"></label><label>Username<input name="username" required pattern="[a-z0-9_]{3,32}" placeholder="Lowercase letters, numbers, underscores" value="' +
    esc(p.username) +
    '"></label><label>Display name<input name="display_name" maxlength="64" value="' +
    esc(p.display_name) +
    '"></label><label>Bio<textarea name="bio" maxlength="300">' +
    esc(p.bio) +
    '</textarea></label><button>Save profile</button><output role="status"></output></form>';
  let form = main.querySelector("form"),
    img = form.querySelector("img");
  if (isTest) form.elements.username.readOnly = true;
  function preview(blob) {
    if (id !== serial) return;
    if (avatarURL) URL.revokeObjectURL(avatarURL);
    img.src = avatarURL = URL.createObjectURL(blob);
    img.hidden = false;
  }
  form.elements.avatar.onchange = () => {
    let f = form.elements.avatar.files[0];
    if (f && f.size <= 2097152) preview(f);
  };
  submit(form, async (f, o) => {
    if (
      [f.get("username"), f.get("display_name")].some(
        (x) => x.replace(/[\s@]/g, "").toLowerCase() === "system",
      )
    )
      throw Error("@SYSTEM is reserved for the automated account.");
    if (
      !isTest &&
      [f.get("username"), f.get("display_name")].some(
        (x) => x.replace(/[\s@]/g, "").toLowerCase() === "test",
      )
    )
      throw Error("@TEST is reserved for website testing.");
    let file = f.get("avatar");
    if (file.size > 2097152) throw Error("Choose an image under 2 MB.");
    f.delete("avatar");
    check(
      await (p.username
        ? db.from("profiles").update(Object.fromEntries(f)).eq("user_id", uid)
        : db
            .from("profiles")
            .insert({ user_id: uid, ...Object.fromEntries(f) })),
    );
    p.username = f.get("username");
    if (file.size) {
      let r = await bucket.upload(path, file, {
        upsert: true,
        contentType: file.type,
      });
      if (r.error)
        throw Error("Profile saved. Avatar upload failed. " + r.error.message);
    }
    o.textContent = "Profile saved.";
  });
  if (p.username) {
    const r = await bucket.download(path);
    if (r.data && !form.elements.avatar.files.length) {
      preview(r.data);
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Remove avatar";
      remove.className = "alt";
      img.after(remove);
      remove.onclick = async () => {
        if (!confirm("Remove your current avatar?")) return;
        let res = await bucket.remove([path]);
        if (res.error) {
          form.querySelector("output").textContent = res.error.message;
          return;
        }
        img.hidden = true;
        form.elements.avatar.value = "";
        remove.remove();
      };
    }
  }
}
boot(async () => {
  await account(1);
  await showProfileAccess();
});
