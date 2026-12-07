const signed = $("Log mock reminder and sign write-back").all();
const results = $input.all();
return results.map((item, index) => ({
  json: {
    message: signed[index]?.json.message ?? "Reminder recorded.",
    convex: item.json,
  },
}));
