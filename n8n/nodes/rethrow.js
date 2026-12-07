const item = $input.first().json;
const message = item.error?.message || item.message || "LendLoop webhook rejected";
throw new Error(String(message));
