// This adapter has no production client, tokens or network fallback.
export function testClient() {
  const uid = "local-web-test",
    key = "astra.sandbox";
  const now = () => new Date().toISOString();
  const store = JSON.parse(sessionStorage.getItem(key) || "null") || {
    profiles: [
      {
        user_id: uid,
        username: "test",
        display_name: "TEST",
        bio: "Testing Astra on the web.",
      },
    ],
    astra_owner: [],
    astra_admins: [],
    astra_badges: [],
    web_limits: [],
    astra_service_accounts: [{ handle: "SYSTEM", bio: "Automated account" }],
    web_controls: [{ banner: "", games_open: true, mods_open: true }],
    games: [{ title: "Test game", description: "Local catalogue entry" }],
    library: [{ source: "Local sample", games: { title: "Test game" } }],
    mods: [
      { title: "Test mod", games: { title: "Test game" }, version: "1.0" },
    ],
    web_posts: [],
    web_notices: [],
    web_reads: [],
    avatar: null,
  };
  function save() {
    sessionStorage.setItem(key, JSON.stringify(store));
  }
  function notify(body) {
    store.web_notices.unshift({
      id: crypto.randomUUID(),
      source: "System",
      service_handle: "SYSTEM",
      body,
      created_at: now(),
    });
  }
  if (!sessionStorage.getItem(key)) {
    notify("Welcome to @TEST. Try marking this message as read.");
    save();
  }
  const media = {
    async download() {
      if (!store.avatar) return { data: null };
      const [prefix, data] = store.avatar.split(",");
      return {
        data: new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], {
          type: prefix.slice(5, -7),
        }),
      };
    },
    async upload(path, file) {
      if (
        !["image/png", "image/webp", "image/jpeg", "image/gif"].includes(
          file.type,
        )
      )
        throw Error("Choose a supported image.");
      const reader = new FileReader();
      store.avatar = await new Promise((resolve, reject) => {
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
      save();
      return { data: { path } };
    },
    async remove() {
      store.avatar = null;
      save();
      return { data: [] };
    },
  };
  function from(name) {
    if (!Object.hasOwn(store, name) || !Array.isArray(store[name]))
      throw Error("Unavailable in website testing.");
    let filters = [],
      limit = Infinity,
      single = false,
      action = "read",
      values,
      unread = false;
    return {
      select() {
        return this;
      },
      order() {
        return this;
      },
      eq(k, v) {
        filters.push((r) => r[k] === v);
        return this;
      },
      is(k, v) {
        if (k === "web_reads" && v === null) unread = true;
        return this;
      },
      limit(n) {
        limit = n;
        return this;
      },
      single() {
        single = true;
        return this;
      },
      maybeSingle() {
        single = true;
        return this;
      },
      insert(x) {
        action = "insert";
        values = x;
        return this;
      },
      update(x) {
        action = "update";
        values = x;
        return this;
      },
      async then(resolve, reject) {
        try {
          let rows = store[name].filter((r) => filters.every((f) => f(r)));
          if (action === "insert" && name === "web_posts") {
            const row = {
              ...values,
              id: crypto.randomUUID(),
              author: uid,
              state: "Pending",
              created_at: now(),
              profiles: { username: "test" },
            };
            store.web_posts.unshift(row);
            rows = [row];
            notify(row.title + " · Pending");
          } else if (
            action === "update" &&
            name === "web_posts" &&
            values.state === "Withdrawn"
          ) {
            rows.forEach((r) => {
              r.state = "Withdrawn";
              notify(r.title + " · Withdrawn");
            });
          } else if (action === "update" && name === "profiles") {
            rows.forEach((r) =>
              Object.assign(r, {
                display_name: values.display_name,
                bio: values.bio,
              }),
            );
          } else if (action === "insert" && name === "web_reads") {
            store.web_reads.push(...values);
          } else if (action !== "read")
            throw Error("No permission for that action.");
          if (action !== "read") save();
          if (name === "web_notices")
            rows = rows
              .map((n) => ({
                ...n,
                web_reads: store.web_reads.filter((r) => r.notice_id === n.id),
              }))
              .filter((n) => !unread || !n.web_reads.length);
          resolve({
            data: single ? rows[0] || null : rows.slice(0, limit),
            count: rows.length,
            error: null,
          });
        } catch (e) {
          reject(e);
        }
      },
    };
  }
  return {
    from,
    storage: {
      from(name) {
        if (name === "avatars") return media;
        throw Error("No test storage for this feature.");
      },
    },
  };
}
