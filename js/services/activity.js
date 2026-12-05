SF.Services.Activity = (() => {
  const { db, nowISO } = SF.Services.core;
  return {
    log(type, description) {
      const d = db();
      d.activity.unshift({
        id: SF.Store.nextId("log"),
        type,
        description,
        timestamp: nowISO(),
      });
      if (d.activity.length > 500) d.activity.length = 500;
    },
    list: () => db().activity,
  };
})();
