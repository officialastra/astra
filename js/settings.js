boot(() => {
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
});
